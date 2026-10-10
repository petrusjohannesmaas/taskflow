//! The Todoist client. It lists, creates, updates, completes and deletes tasks
//! in the Inbox through API v1. Dates and times cross the boundary as `YYYY-MM-DD`
//! and `HH:MM` in this computer's time zone, and Todoist gets UTC.

use crate::error::{AppError, ErrorKind};
use crate::secrets::{SecretStore, TODOIST_KEY};
use chrono::{DateTime, Local, LocalResult, NaiveDate, NaiveDateTime, NaiveTime, TimeZone, Utc};
use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use std::sync::Arc;
use std::time::Duration;

pub const BASE_URL: &str = "https://api.todoist.com/api/v1";

const REQUEST_TIMEOUT: Duration = Duration::from_secs(20);

/// A task as the screen sees it. `date` is `YYYY-MM-DD` and `time` is `HH:MM`,
/// both in local time.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Task {
    pub id: String,
    pub title: String,
    pub description: String,
    pub date: Option<String>,
    pub time: Option<String>,
}

/// What the screen sends to add a task or to replace a task's fields.
#[derive(Debug, Clone, Default, Deserialize)]
pub struct TaskInput {
    pub title: String,
    pub description: Option<String>,
    pub date: Option<String>,
    pub time: Option<String>,
    /// For an update: leave the task's due value as it is, whatever `date` and
    /// `time` say. A title or description edit uses it, so a recurring task
    /// keeps its recurrence.
    #[serde(default)]
    pub keep_due: bool,
}

/// Converts between local time and UTC. A trait so tests can pick the offset
/// and simulate the hours a clock change skips or repeats.
pub trait Zone: Send + Sync {
    fn to_utc(&self, local: NaiveDateTime) -> LocalResult<DateTime<Utc>>;
    fn to_local(&self, utc: DateTime<Utc>) -> NaiveDateTime;
}

/// This computer's time zone.
pub struct LocalZone;

impl Zone for LocalZone {
    fn to_utc(&self, local: NaiveDateTime) -> LocalResult<DateTime<Utc>> {
        Local.from_local_datetime(&local).map(|d| d.with_timezone(&Utc))
    }

    fn to_local(&self, utc: DateTime<Utc>) -> NaiveDateTime {
        utc.with_timezone(&Local).naive_local()
    }
}

pub struct TodoistClient {
    http: reqwest::Client,
    base_url: String,
    key: String,
    zone: Arc<dyn Zone>,
}

impl TodoistClient {
    pub fn new(base_url: &str, key: &str) -> Result<Self, AppError> {
        Self::with_zone(base_url, key, Arc::new(LocalZone))
    }

    pub fn with_zone(base_url: &str, key: &str, zone: Arc<dyn Zone>) -> Result<Self, AppError> {
        // A client that failed to build must not fall back to one with no timeout.
        let http = reqwest::Client::builder()
            .timeout(REQUEST_TIMEOUT)
            .build()
            .map_err(|_| AppError::new(ErrorKind::Network, "Could not set up the connection to Todoist."))?;
        Ok(Self { http, base_url: base_url.trim_end_matches('/').to_string(), key: key.to_string(), zone })
    }

    /// Every task in the Inbox, in Todoist's order.
    pub async fn list_tasks(&self) -> Result<Vec<Task>, AppError> {
        let inbox = self.inbox_id().await?;
        let tasks: Vec<ApiTask> = self.get_all("/tasks", &[("project_id", inbox.as_str())]).await?;
        Ok(tasks.into_iter().map(|task| task.into_task(self.zone.as_ref())).collect())
    }

    /// Adds a task to the Inbox, which is where Todoist puts a task with no project.
    pub async fn add_task(&self, input: &TaskInput) -> Result<Task, AppError> {
        let mut body = fields(input, self.zone.as_ref())?;
        if body.get("description").is_some_and(|d| d == "") {
            body.remove("description");
        }
        body.remove("due_string");
        let request = self.http.post(self.url("/tasks")).json(&body);
        self.task_answer(request).await
    }

    /// Replaces the title, description, date and time. No date clears both date and
    /// time. With `keep_due` the date and time are left as they are.
    pub async fn update_task(&self, id: &str, input: &TaskInput) -> Result<Task, AppError> {
        let body = if input.keep_due { title_and_description(input)? } else { fields(input, self.zone.as_ref())? };
        let request = self.http.post(self.url(&format!("/tasks/{id}"))).json(&body);
        self.task_answer(request).await
    }

    pub async fn complete_task(&self, id: &str) -> Result<(), AppError> {
        self.send(self.http.post(self.url(&format!("/tasks/{id}/close")))).await.map(drop)
    }

    pub async fn delete_task(&self, id: &str) -> Result<(), AppError> {
        self.send(self.http.delete(self.url(&format!("/tasks/{id}")))).await.map(drop)
    }

    fn url(&self, path: &str) -> String {
        format!("{}{path}", self.base_url)
    }

    async fn send(&self, request: reqwest::RequestBuilder) -> Result<reqwest::Response, AppError> {
        let response = request
            .bearer_auth(&self.key)
            .send()
            .await
            .map_err(|_| AppError::new(ErrorKind::Network, "Could not reach Todoist. Check the internet connection."))?;
        match response.status().as_u16() {
            401 | 403 => Err(AppError::new(ErrorKind::RejectedKey, "Todoist rejected the API key.")),
            code if !response.status().is_success() => {
                Err(AppError::new(ErrorKind::Network, format!("Todoist answered with an error (HTTP {code}).")))
            }
            _ => Ok(response),
        }
    }

    async fn task_answer(&self, request: reqwest::RequestBuilder) -> Result<Task, AppError> {
        let task: ApiTask = self.send(request).await?.json().await.map_err(unreadable)?;
        Ok(task.into_task(self.zone.as_ref()))
    }

    /// Every item of a list endpoint, following `next_cursor` until it is empty.
    async fn get_all<T: DeserializeOwned>(&self, path: &str, query: &[(&str, &str)]) -> Result<Vec<T>, AppError> {
        let mut items = Vec::new();
        let mut cursor: Option<String> = None;
        loop {
            let mut request = self.http.get(self.url(path)).query(query);
            if let Some(cursor) = &cursor {
                request = request.query(&[("cursor", cursor.as_str())]);
            }
            let page: Page<T> = self.send(request).await?.json().await.map_err(unreadable)?;
            items.extend(page.results);
            match page.next_cursor {
                Some(next) if !next.is_empty() => cursor = Some(next),
                _ => return Ok(items),
            }
        }
    }

    /// The Inbox is the project Todoist marks with `inbox_project`.
    async fn inbox_id(&self) -> Result<String, AppError> {
        let projects: Vec<ApiProject> = self.get_all("/projects", &[]).await?;
        projects
            .into_iter()
            .find(|project| project.inbox_project)
            .map(|project| project.id)
            .ok_or_else(|| AppError::new(ErrorKind::Network, "Todoist did not list an Inbox project."))
    }
}

fn unreadable(_: reqwest::Error) -> AppError {
    AppError::new(ErrorKind::Network, "Todoist sent an answer this app could not read.")
}

#[derive(Deserialize)]
struct Page<T> {
    results: Vec<T>,
    next_cursor: Option<String>,
}

#[derive(Deserialize)]
struct ApiProject {
    id: String,
    #[serde(default)]
    inbox_project: bool,
}

#[derive(Deserialize)]
struct ApiTask {
    id: String,
    content: String,
    description: Option<String>,
    due: Option<ApiDue>,
}

#[derive(Deserialize)]
struct ApiDue {
    date: Option<String>,
    datetime: Option<String>,
}

impl ApiTask {
    fn into_task(self, zone: &dyn Zone) -> Task {
        let (date, time) = self.due.map(|due| due.local_parts(zone)).unwrap_or_default();
        Task { id: self.id, title: self.content, description: self.description.unwrap_or_default(), date, time }
    }
}

impl ApiDue {
    /// The date and time to show. A moment with a zone (`Z` or an offset) is
    /// converted to local time. One without a zone is a floating time, shown as it is.
    fn local_parts(self, zone: &dyn Zone) -> (Option<String>, Option<String>) {
        let text = [self.datetime, self.date].into_iter().flatten().find(|t| !t.is_empty());
        let Some(text) = text else { return (None, None) };
        let show = |moment: NaiveDateTime| {
            (Some(moment.format("%Y-%m-%d").to_string()), Some(moment.format("%H:%M").to_string()))
        };
        if let Ok(moment) = DateTime::parse_from_rfc3339(&text) {
            return show(zone.to_local(moment.with_timezone(&Utc)));
        }
        if let Ok(moment) = NaiveDateTime::parse_from_str(&text, "%Y-%m-%dT%H:%M:%S%.f") {
            return show(moment);
        }
        match text.get(..10).and_then(|day| NaiveDate::parse_from_str(day, "%Y-%m-%d").ok()) {
            Some(day) => (Some(day.format("%Y-%m-%d").to_string()), None),
            None => (None, None),
        }
    }
}

/// Checks the title and builds the fields every request has.
fn title_and_description(input: &TaskInput) -> Result<Map<String, Value>, AppError> {
    let title = input.title.trim();
    if title.is_empty() {
        return Err(AppError::invalid("Enter a title for the task."));
    }
    let mut body = Map::new();
    body.insert("content".into(), json!(title));
    body.insert("description".into(), json!(input.description.as_deref().map(str::trim).unwrap_or("")));
    Ok(body)
}

/// Checks the input and builds the request fields. Without a date the fields
/// say "no date", which an add drops and an update sends to clear the due date.
fn fields(input: &TaskInput, zone: &dyn Zone) -> Result<Map<String, Value>, AppError> {
    let mut body = title_and_description(input)?;
    let date = match input.date.as_deref().map(str::trim).filter(|d| !d.is_empty()) {
        Some(text) => Some(
            Some(text)
                .filter(|t| t.len() == 10)
                .and_then(|t| NaiveDate::parse_from_str(t, "%Y-%m-%d").ok())
                .ok_or_else(|| AppError::invalid("The date must be a real day, such as 2026-10-12."))?,
        ),
        None => None,
    };
    let time = match input.time.as_deref().map(str::trim).filter(|t| !t.is_empty()) {
        Some(text) => Some(
            Some(text)
                .filter(|t| t.len() == 5)
                .and_then(|t| NaiveTime::parse_from_str(t, "%H:%M").ok())
                .ok_or_else(|| AppError::invalid("The time must be in 24-hour form, such as 09:30."))?,
        ),
        None => None,
    };

    match (date, time) {
        (None, Some(_)) => return Err(AppError::invalid("Pick a date before setting a time.")),
        (None, None) => {
            body.insert("due_string".into(), json!("no date"));
        }
        (Some(date), None) => {
            body.insert("due_date".into(), json!(date.format("%Y-%m-%d").to_string()));
        }
        (Some(date), Some(time)) => {
            let local = date.and_time(time);
            let utc = match zone.to_utc(local) {
                LocalResult::Single(utc) => utc,
                // The clocks showed this time twice. Take the earlier moment.
                LocalResult::Ambiguous(first, second) => first.min(second),
                LocalResult::None => {
                    return Err(AppError::invalid(format!(
                        "{} on {} does not exist in this time zone, because the clocks skip it. Pick another time.",
                        time.format("%H:%M"),
                        date.format("%Y-%m-%d"),
                    )));
                }
            };
            body.insert("due_datetime".into(), json!(utc.format("%Y-%m-%dT%H:%M:%SZ").to_string()));
        }
    }
    Ok(body)
}

/// Builds a client with the key from the store. It reads the key on every
/// call, so a key saved or removed a moment ago counts at once.
pub fn client_from(store: &dyn SecretStore, base_url: &str) -> Result<TodoistClient, AppError> {
    match store.get(TODOIST_KEY)? {
        Some(key) => TodoistClient::new(base_url, &key),
        None => Err(AppError::new(ErrorKind::NoKey, "No Todoist API key is saved. Add one in Settings, API Keys.")),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::secrets::testing::MemoryStore;
    use crate::secrets::TODOIST_KEY;
    use chrono::FixedOffset;
    use serde_json::{json, Value};
    use wiremock::matchers::{body_json, header, method, path, query_param, query_param_is_missing};
    use wiremock::{Mock, MockServer, ResponseTemplate};

    const KEY: &str = "test-key";

    /// A zone two hours ahead of UTC.
    struct Plus2;

    impl Zone for Plus2 {
        fn to_utc(&self, local: NaiveDateTime) -> LocalResult<DateTime<Utc>> {
            let offset = FixedOffset::east_opt(2 * 3600).unwrap();
            offset.from_local_datetime(&local).map(|d| d.with_timezone(&Utc))
        }

        fn to_local(&self, utc: DateTime<Utc>) -> NaiveDateTime {
            utc.with_timezone(&FixedOffset::east_opt(2 * 3600).unwrap()).naive_local()
        }
    }

    /// A zone where the clocks skipped this local time.
    struct Skipped;

    impl Zone for Skipped {
        fn to_utc(&self, _: NaiveDateTime) -> LocalResult<DateTime<Utc>> {
            LocalResult::None
        }

        fn to_local(&self, utc: DateTime<Utc>) -> NaiveDateTime {
            utc.naive_utc()
        }
    }

    /// A zone where the clocks showed this local time twice, an hour apart.
    struct Repeated;

    impl Zone for Repeated {
        fn to_utc(&self, local: NaiveDateTime) -> LocalResult<DateTime<Utc>> {
            let first = Utc.from_utc_datetime(&(local - chrono::Duration::hours(2)));
            let second = Utc.from_utc_datetime(&(local - chrono::Duration::hours(1)));
            LocalResult::Ambiguous(first, second)
        }

        fn to_local(&self, utc: DateTime<Utc>) -> NaiveDateTime {
            utc.naive_utc()
        }
    }

    fn client(server: &MockServer) -> TodoistClient {
        TodoistClient::with_zone(&server.uri(), KEY, Arc::new(Plus2)).unwrap()
    }

    fn input(title: &str, description: Option<&str>, date: Option<&str>, time: Option<&str>) -> TaskInput {
        TaskInput {
            title: title.into(),
            description: description.map(Into::into),
            date: date.map(Into::into),
            time: time.map(Into::into),
            keep_due: false,
        }
    }

    async fn requests(server: &MockServer) -> usize {
        server.received_requests().await.unwrap().len()
    }

    fn task_json(id: &str, title: &str, due: Value) -> Value {
        json!({ "id": id, "content": title, "description": "", "due": due, "project_id": "inbox-id" })
    }

    async fn mount_inbox(server: &MockServer) {
        Mock::given(method("GET"))
            .and(path("/projects"))
            .and(header("Authorization", "Bearer test-key"))
            .respond_with(ResponseTemplate::new(200).set_body_json(json!({
                "results": [
                    { "id": "other-id", "inbox_project": false },
                    { "id": "inbox-id", "inbox_project": true }
                ],
                "next_cursor": null
            })))
            .mount(server)
            .await;
    }

    async fn mount_tasks(server: &MockServer, results: Vec<Value>) {
        Mock::given(method("GET"))
            .and(path("/tasks"))
            .and(query_param("project_id", "inbox-id"))
            .and(header("Authorization", "Bearer test-key"))
            .respond_with(ResponseTemplate::new(200).set_body_json(json!({ "results": results, "next_cursor": null })))
            .mount(server)
            .await;
    }

    #[tokio::test]
    async fn lists_the_tasks_of_the_inbox_project_found_across_pages() {
        let server = MockServer::start().await;
        Mock::given(method("GET"))
            .and(path("/projects"))
            .and(query_param_is_missing("cursor"))
            .respond_with(ResponseTemplate::new(200).set_body_json(json!({
                "results": [{ "id": "other-id", "inbox_project": false }],
                "next_cursor": "page2"
            })))
            .mount(&server)
            .await;
        Mock::given(method("GET"))
            .and(path("/projects"))
            .and(query_param("cursor", "page2"))
            .respond_with(ResponseTemplate::new(200).set_body_json(json!({
                "results": [{ "id": "inbox-id", "inbox_project": true }],
                "next_cursor": null
            })))
            .mount(&server)
            .await;
        mount_tasks(&server, vec![task_json("t1", "First", Value::Null)]).await;

        let tasks = client(&server).list_tasks().await.unwrap();

        assert_eq!(tasks.len(), 1);
        assert_eq!(tasks[0].id, "t1");
        assert_eq!(tasks[0].title, "First");
    }

    #[tokio::test]
    async fn lists_every_page_of_tasks() {
        let server = MockServer::start().await;
        mount_inbox(&server).await;
        Mock::given(method("GET"))
            .and(path("/tasks"))
            .and(query_param("project_id", "inbox-id"))
            .and(query_param_is_missing("cursor"))
            .respond_with(ResponseTemplate::new(200).set_body_json(json!({
                "results": [task_json("t1", "One", Value::Null)],
                "next_cursor": "c2"
            })))
            .mount(&server)
            .await;
        Mock::given(method("GET"))
            .and(path("/tasks"))
            .and(query_param("project_id", "inbox-id"))
            .and(query_param("cursor", "c2"))
            .respond_with(ResponseTemplate::new(200).set_body_json(json!({
                "results": [task_json("t2", "Two", Value::Null)],
                "next_cursor": null
            })))
            .mount(&server)
            .await;

        let titles: Vec<_> = client(&server).list_tasks().await.unwrap().into_iter().map(|t| t.title).collect();

        assert_eq!(titles, ["One", "Two"]);
    }

    #[tokio::test]
    async fn an_account_with_no_inbox_project_is_an_error() {
        let server = MockServer::start().await;
        Mock::given(method("GET"))
            .and(path("/projects"))
            .respond_with(ResponseTemplate::new(200).set_body_json(json!({
                "results": [{ "id": "other-id", "inbox_project": false }],
                "next_cursor": null
            })))
            .mount(&server)
            .await;

        let error = client(&server).list_tasks().await.unwrap_err();

        assert_eq!(error.kind, ErrorKind::Network);
        assert!(error.message.contains("Inbox"), "{}", error.message);
    }

    #[tokio::test]
    async fn shows_the_title_description_date_and_time_in_local_time() {
        let server = MockServer::start().await;
        mount_inbox(&server).await;
        mount_tasks(
            &server,
            vec![
                json!({
                    "id": "t1", "content": "Zoned", "description": "Notes",
                    "due": { "date": "2026-10-12", "datetime": "2026-10-12T10:30:00Z" }
                }),
                json!({
                    "id": "t2", "content": "Past midnight locally", "description": "",
                    "due": { "date": "2026-10-12", "datetime": "2026-10-12T23:30:00Z" }
                }),
                json!({
                    "id": "t3", "content": "Floating", "description": "",
                    "due": { "date": "2026-10-12", "datetime": "2026-10-12T12:30:00" }
                }),
                json!({ "id": "t4", "content": "Date only", "description": "", "due": { "date": "2026-10-12" } }),
                json!({ "id": "t5", "content": "No date", "description": null, "due": null }),
            ],
        )
        .await;

        let tasks = client(&server).list_tasks().await.unwrap();
        let shown: Vec<_> = tasks
            .iter()
            .map(|t| (t.description.as_str(), t.date.as_deref(), t.time.as_deref()))
            .collect();

        assert_eq!(
            shown,
            [
                ("Notes", Some("2026-10-12"), Some("12:30")),
                ("", Some("2026-10-13"), Some("01:30")),
                ("", Some("2026-10-12"), Some("12:30")),
                ("", Some("2026-10-12"), None),
                ("", None, None),
            ]
        );
    }

    #[tokio::test]
    async fn reads_a_date_time_given_in_the_date_field_alone() {
        let server = MockServer::start().await;
        mount_inbox(&server).await;
        mount_tasks(
            &server,
            vec![json!({ "id": "t1", "content": "A", "description": "", "due": { "date": "2026-10-12T10:30:00.000000Z" } })],
        )
        .await;

        let tasks = client(&server).list_tasks().await.unwrap();

        assert_eq!((tasks[0].date.as_deref(), tasks[0].time.as_deref()), (Some("2026-10-12"), Some("12:30")));
    }

    #[tokio::test]
    async fn adds_a_task_with_only_a_title() {
        let server = MockServer::start().await;
        Mock::given(method("POST"))
            .and(path("/tasks"))
            .and(header("Authorization", "Bearer test-key"))
            .and(body_json(json!({ "content": "Buy milk" })))
            .respond_with(ResponseTemplate::new(200).set_body_json(task_json("new1", "Buy milk", Value::Null)))
            .expect(1)
            .mount(&server)
            .await;

        let task = client(&server).add_task(&input("  Buy milk ", None, None, None)).await.unwrap();

        assert_eq!((task.id.as_str(), task.title.as_str()), ("new1", "Buy milk"));
    }

    #[tokio::test]
    async fn sends_a_description_and_a_date_alone_as_due_date() {
        let server = MockServer::start().await;
        Mock::given(method("POST"))
            .and(path("/tasks"))
            .and(body_json(json!({ "content": "Pay", "description": "Rent", "due_date": "2026-10-12" })))
            .respond_with(ResponseTemplate::new(200).set_body_json(task_json("n", "Pay", json!({ "date": "2026-10-12" }))))
            .expect(1)
            .mount(&server)
            .await;

        let task = client(&server).add_task(&input("Pay", Some("Rent"), Some("2026-10-12"), None)).await.unwrap();

        assert_eq!(task.date.as_deref(), Some("2026-10-12"));
    }

    #[tokio::test]
    async fn sends_a_date_and_time_as_due_datetime_in_utc() {
        let server = MockServer::start().await;
        Mock::given(method("POST"))
            .and(path("/tasks"))
            .and(body_json(json!({ "content": "Call", "due_datetime": "2026-10-12T10:30:00Z" })))
            .respond_with(ResponseTemplate::new(200).set_body_json(task_json(
                "n",
                "Call",
                json!({ "date": "2026-10-12", "datetime": "2026-10-12T10:30:00Z" }),
            )))
            .expect(1)
            .mount(&server)
            .await;

        let task = client(&server).add_task(&input("Call", None, Some("2026-10-12"), Some("12:30"))).await.unwrap();

        assert_eq!((task.date.as_deref(), task.time.as_deref()), (Some("2026-10-12"), Some("12:30")));
    }

    #[tokio::test]
    async fn an_empty_title_is_refused_before_any_request() {
        let server = MockServer::start().await;

        let error = client(&server).add_task(&input("   ", None, None, None)).await.unwrap_err();

        assert_eq!(error.kind, ErrorKind::Invalid);
        assert_eq!(requests(&server).await, 0);
    }

    #[tokio::test]
    async fn a_time_without_a_date_is_refused_before_any_request() {
        let server = MockServer::start().await;

        let error = client(&server).add_task(&input("A", None, None, Some("09:00"))).await.unwrap_err();

        assert_eq!(error.kind, ErrorKind::Invalid);
        assert_eq!(requests(&server).await, 0);
    }

    #[tokio::test]
    async fn a_bad_date_or_time_is_refused_before_any_request() {
        let server = MockServer::start().await;
        let client = client(&server);

        for (date, time) in [("2026-02-30", None), ("12/10/2026", None), ("2026-10-12", Some("9:00")), ("2026-10-12", Some("24:00")), ("2026-10-12", Some("12:60"))] {
            let error = client.add_task(&input("A", None, Some(date), time)).await.unwrap_err();
            assert_eq!(error.kind, ErrorKind::Invalid, "{date} {time:?}");
        }
        assert_eq!(requests(&server).await, 0);
    }

    #[tokio::test]
    async fn a_time_the_clocks_skipped_is_refused() {
        let server = MockServer::start().await;
        let client = TodoistClient::with_zone(&server.uri(), KEY, Arc::new(Skipped)).unwrap();

        let error = client.add_task(&input("A", None, Some("2026-03-29"), Some("02:30"))).await.unwrap_err();

        assert_eq!(error.kind, ErrorKind::Invalid);
        assert!(error.message.contains("02:30"), "{}", error.message);
        assert_eq!(requests(&server).await, 0);
    }

    #[tokio::test]
    async fn a_time_that_happens_twice_uses_the_earlier_one() {
        let server = MockServer::start().await;
        Mock::given(method("POST"))
            .and(path("/tasks"))
            .and(body_json(json!({ "content": "A", "due_datetime": "2026-10-25T00:30:00Z" })))
            .respond_with(ResponseTemplate::new(200).set_body_json(task_json("n", "A", Value::Null)))
            .expect(1)
            .mount(&server)
            .await;
        let client = TodoistClient::with_zone(&server.uri(), KEY, Arc::new(Repeated)).unwrap();

        client.add_task(&input("A", None, Some("2026-10-25"), Some("02:30"))).await.unwrap();
    }

    #[tokio::test]
    async fn updates_every_field_and_clears_a_missing_description() {
        let server = MockServer::start().await;
        Mock::given(method("POST"))
            .and(path("/tasks/t1"))
            .and(header("Authorization", "Bearer test-key"))
            .and(body_json(json!({ "content": "New", "description": "", "due_datetime": "2026-10-13T07:00:00Z" })))
            .respond_with(ResponseTemplate::new(200).set_body_json(task_json("t1", "New", Value::Null)))
            .expect(1)
            .mount(&server)
            .await;

        client(&server).update_task("t1", &input("New", None, Some("2026-10-13"), Some("09:00"))).await.unwrap();
    }

    #[tokio::test]
    async fn updates_a_date_alone_as_due_date() {
        let server = MockServer::start().await;
        Mock::given(method("POST"))
            .and(path("/tasks/t1"))
            .and(body_json(json!({ "content": "T", "description": "D", "due_date": "2026-10-13" })))
            .respond_with(ResponseTemplate::new(200).set_body_json(task_json("t1", "T", Value::Null)))
            .expect(1)
            .mount(&server)
            .await;

        client(&server).update_task("t1", &input("T", Some("D"), Some("2026-10-13"), None)).await.unwrap();
    }

    #[tokio::test]
    async fn an_update_that_keeps_the_due_value_sends_no_due_fields() {
        let server = MockServer::start().await;
        Mock::given(method("POST"))
            .and(path("/tasks/t1"))
            .and(body_json(json!({ "content": "New title", "description": "D" })))
            .respond_with(ResponseTemplate::new(200).set_body_json(task_json("t1", "New title", Value::Null)))
            .expect(1)
            .mount(&server)
            .await;
        let keep = TaskInput { keep_due: true, ..input("New title", Some("D"), Some("2026-10-13"), Some("09:00")) };

        client(&server).update_task("t1", &keep).await.unwrap();
    }

    #[tokio::test]
    async fn a_kept_due_value_still_needs_a_title() {
        let server = MockServer::start().await;
        let keep = TaskInput { keep_due: true, ..input(" ", None, None, None) };

        let error = client(&server).update_task("t1", &keep).await.unwrap_err();

        assert_eq!(error.kind, ErrorKind::Invalid);
        assert_eq!(requests(&server).await, 0);
    }

    #[tokio::test]
    async fn clearing_the_date_sends_no_date_which_also_clears_the_time() {
        let server = MockServer::start().await;
        Mock::given(method("POST"))
            .and(path("/tasks/t1"))
            .and(body_json(json!({ "content": "T", "description": "D", "due_string": "no date" })))
            .respond_with(ResponseTemplate::new(200).set_body_json(task_json("t1", "T", Value::Null)))
            .expect(1)
            .mount(&server)
            .await;

        let task = client(&server).update_task("t1", &input("T", Some("D"), None, None)).await.unwrap();

        assert_eq!((task.date, task.time), (None, None));
    }

    #[tokio::test]
    async fn an_update_with_an_empty_title_is_refused_before_any_request() {
        let server = MockServer::start().await;

        let error = client(&server).update_task("t1", &input("", None, None, None)).await.unwrap_err();

        assert_eq!(error.kind, ErrorKind::Invalid);
        assert_eq!(requests(&server).await, 0);
    }

    #[tokio::test]
    async fn completes_a_task_with_post_close() {
        let server = MockServer::start().await;
        Mock::given(method("POST"))
            .and(path("/tasks/t1/close"))
            .and(header("Authorization", "Bearer test-key"))
            .respond_with(ResponseTemplate::new(204))
            .expect(1)
            .mount(&server)
            .await;

        client(&server).complete_task("t1").await.unwrap();
    }

    #[tokio::test]
    async fn deletes_a_task_with_delete() {
        let server = MockServer::start().await;
        Mock::given(method("DELETE"))
            .and(path("/tasks/t1"))
            .and(header("Authorization", "Bearer test-key"))
            .respond_with(ResponseTemplate::new(204))
            .expect(1)
            .mount(&server)
            .await;

        client(&server).delete_task("t1").await.unwrap();
    }

    #[tokio::test]
    async fn a_401_or_403_says_todoist_rejected_the_key() {
        for status in [401, 403] {
            let server = MockServer::start().await;
            Mock::given(method("DELETE")).respond_with(ResponseTemplate::new(status)).mount(&server).await;

            let error = client(&server).delete_task("t1").await.unwrap_err();

            assert_eq!(error.kind, ErrorKind::RejectedKey, "{status}");
            assert_eq!(error.message, "Todoist rejected the API key.");
        }
    }

    #[tokio::test]
    async fn another_failure_becomes_a_plain_message_with_the_status() {
        for status in [400, 404, 429, 500] {
            let server = MockServer::start().await;
            Mock::given(method("POST")).respond_with(ResponseTemplate::new(status)).mount(&server).await;

            let error = client(&server).complete_task("t1").await.unwrap_err();

            assert_eq!(error.kind, ErrorKind::Network, "{status}");
            assert!(error.message.contains(&status.to_string()), "{}", error.message);
        }
    }

    #[tokio::test]
    async fn an_unreachable_todoist_becomes_a_plain_message() {
        // Nothing listens on port 1.
        let client = TodoistClient::with_zone("http://127.0.0.1:1", KEY, Arc::new(Plus2)).unwrap();

        let error = client.list_tasks().await.unwrap_err();

        assert_eq!(error.kind, ErrorKind::Network);
        assert!(error.message.starts_with("Could not reach Todoist"), "{}", error.message);
        assert!(!error.message.contains(KEY));
    }

    #[test]
    fn a_missing_key_returns_the_no_key_error() {
        let error = client_from(&MemoryStore::default(), "http://x").err().unwrap();

        assert_eq!(error.kind, ErrorKind::NoKey);
    }

    #[tokio::test]
    async fn reads_the_key_from_the_store_on_every_call() {
        let server = MockServer::start().await;
        Mock::given(method("DELETE"))
            .and(header("Authorization", "Bearer first"))
            .respond_with(ResponseTemplate::new(204))
            .expect(1)
            .mount(&server)
            .await;
        Mock::given(method("DELETE"))
            .and(header("Authorization", "Bearer second"))
            .respond_with(ResponseTemplate::new(204))
            .expect(1)
            .mount(&server)
            .await;
        let store = MemoryStore::with_key("first");

        client_from(&store, &server.uri()).unwrap().delete_task("t1").await.unwrap();
        store.secrets.lock().unwrap().insert(TODOIST_KEY.to_string(), "second".to_string());
        client_from(&store, &server.uri()).unwrap().delete_task("t1").await.unwrap();
    }
}
