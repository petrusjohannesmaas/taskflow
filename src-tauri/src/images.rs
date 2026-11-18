//! The profile picture: the kept original, the square thumbnail cut from the
//! crop, and the picture that comes in from a file.
//!
//! The crop is stored as fractions so it survives a resize of the original:
//! `x` and `y` are fractions of the width and height, and `size` is a fraction
//! of the shorter side. Each is between 0 and 1.

use std::fs;
use std::io::Cursor;
use std::path::{Path, PathBuf};

use base64::{Engine, engine::general_purpose::STANDARD};
use image::{DynamicImage, ExtendedColorType, ImageEncoder, imageops::FilterType};
use serde::{Deserialize, Serialize};

use crate::error::AppError;

/// The longest side of the kept original, in pixels.
pub const MAX_LONG_SIDE: u32 = 1_600;

/// The smallest crop, as a share of the shorter side. `src/lib/crop.ts`
/// mirrors this value as `MIN_CROP_SHARE`.
pub const MIN_CROP_SHARE: f64 = 0.1;

/// The side of a thumbnail, in pixels.
pub const THUMB_SIDE: u32 = 512;

/// The profile picture's id. There is only one picture, so the folder holds
/// one original and one thumbnail.
pub const PROFILE_IMAGE_ID: i64 = 0;

const JPEG_QUALITY: u8 = 90;

/// A prepared image, already scaled and encoded as JPEG, on its way into the
/// crop tool.
#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct PreparedImage {
    /// Base64 JPEG.
    pub data: String,
    pub width: u32,
    pub height: u32,
}

/// The square to cut from the original, in fractions of the image.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Crop {
    pub x: f64,
    pub y: f64,
    pub size: f64,
}

/// The kept original, the thumbnail and the crop they belong to.
#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct StoredImage {
    /// Base64 JPEG of the kept original.
    pub original: String,
    /// Base64 JPEG of the 512 px square.
    pub thumb: String,
    pub width: u32,
    pub height: u32,
    pub crop_x: f64,
    pub crop_y: f64,
    pub crop_size: f64,
}

/// The file name of the kept original.
pub fn file_name(id: i64) -> String {
    format!("{id}.jpg")
}

pub fn original_path(images_dir: &Path, id: i64) -> PathBuf {
    images_dir.join(file_name(id))
}

pub fn thumb_path(images_dir: &Path, id: i64) -> PathBuf {
    images_dir.join(format!("{id}-thumb.jpg"))
}

/// Decodes and scales an image, ready for the crop tool. Only PNG, JPEG and
/// WebP are accepted.
pub fn prepare(bytes: &[u8]) -> Result<PreparedImage, AppError> {
    let image = decode(bytes)?;
    prepare_image(image)
}

/// Reads a file and prepares it, for the open dialog.
pub fn prepare_file(path: &Path) -> Result<PreparedImage, AppError> {
    let bytes = fs::read(path)
        .map_err(|error| AppError::storage(format!("Could not read {}: {error}", path.display())))?;
    prepare(&bytes)
}

/// Saves a prepared image as the original and cuts its thumbnail.
pub fn store(images_dir: &Path, id: i64, data: &str, crop: Crop) -> Result<StoredImage, AppError> {
    let bytes = STANDARD
        .decode(data)
        .map_err(|_| AppError::invalid("The image could not be read"))?;
    let image = scale_down(decode(&bytes)?);
    let (x, y, size) = crop_pixels(crop, image.width(), image.height())?;

    fs::create_dir_all(images_dir)
        .map_err(|error| AppError::storage(format!("Could not create {}: {error}", images_dir.display())))?;
    let original = encode_jpeg(&image)?;
    fs::write(original_path(images_dir, id), &original)
        .map_err(|error| AppError::storage(format!("Could not save the image: {error}")))?;
    let thumb = write_thumb(images_dir, id, &image, x, y, size)?;

    Ok(StoredImage {
        original: STANDARD.encode(original),
        thumb,
        width: image.width(),
        height: image.height(),
        crop_x: crop.x,
        crop_y: crop.y,
        crop_size: crop.size,
    })
}

/// The 512 px thumbnail, base64 JPEG, for the profile menu.
pub fn read_thumb(images_dir: &Path, id: i64) -> Result<String, AppError> {
    match fs::read(thumb_path(images_dir, id)) {
        Ok(bytes) => Ok(STANDARD.encode(bytes)),
        Err(_) => {
            let original = read_original(images_dir, id)?;
            let image = decode(&original)?;
            let crop = default_crop(image.width(), image.height());
            let (x, y, size) = crop_pixels(crop, image.width(), image.height())?;
            write_thumb(images_dir, id, &image, x, y, size)
        }
    }
}

/// Deletes the picture's original and thumbnail. Missing files are not an
/// error.
pub fn delete(images_dir: &Path, id: i64) -> Result<(), AppError> {
    for path in [original_path(images_dir, id), thumb_path(images_dir, id)] {
        match fs::remove_file(&path) {
            Ok(()) => {}
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => {}
            Err(error) => {
                return Err(AppError::storage(format!("Could not remove {}: {error}", path.display())));
            }
        }
    }
    Ok(())
}

/// Empties the images folder, before an end-to-end scenario. A missing folder
/// is fine.
pub fn clear(images_dir: &Path) -> Result<(), AppError> {
    let entries = match fs::read_dir(images_dir) {
        Ok(entries) => entries,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(()),
        Err(error) => {
            return Err(AppError::storage(format!("Could not read {}: {error}", images_dir.display())));
        }
    };
    for entry in entries {
        let path = entry
            .map_err(|error| AppError::storage(format!("Could not read {}: {error}", images_dir.display())))?
            .path();
        if path.is_file() {
            fs::remove_file(&path)
                .map_err(|error| AppError::storage(format!("Could not remove {}: {error}", path.display())))?;
        }
    }
    Ok(())
}

/// The centred square that fills the shorter side, in fractions.
pub fn default_crop(width: u32, height: u32) -> Crop {
    let short = width.min(height) as f64;
    Crop {
        x: (width as f64 - short) / 2.0 / width as f64,
        y: (height as f64 - short) / 2.0 / height as f64,
        size: 1.0,
    }
}

/// The crop as pixels, refusing one that reaches outside the image.
fn crop_pixels(crop: Crop, width: u32, height: u32) -> Result<(u32, u32, u32), AppError> {
    if !crop.x.is_finite() || !crop.y.is_finite() || !crop.size.is_finite() {
        return Err(AppError::invalid("The crop is not a number"));
    }
    if crop.x < 0.0 || crop.y < 0.0 || crop.size <= 0.0 || crop.size > 1.0 {
        return Err(AppError::invalid("The crop is outside the image"));
    }
    if crop.size < MIN_CROP_SHARE {
        return Err(AppError::invalid(format!(
            "The crop is too small. Choose at least {}% of the image's shorter side",
            (MIN_CROP_SHARE * 100.0).round()
        )));
    }
    let short = width.min(height) as f64;
    let left = crop.x * width as f64;
    let top = crop.y * height as f64;
    let side = crop.size * short;
    if left + side > width as f64 + 1e-6 || top + side > height as f64 + 1e-6 {
        return Err(AppError::invalid("The crop is outside the image"));
    }
    if width == 0 || height == 0 {
        return Err(AppError::invalid("The image has no size"));
    }

    let side_px = (side.round() as u32).clamp(1, width.min(height));
    let left_px = (left.round() as u32).min(width - side_px);
    let top_px = (top.round() as u32).min(height - side_px);
    Ok((left_px, top_px, side_px))
}

fn prepare_image(image: DynamicImage) -> Result<PreparedImage, AppError> {
    let image = scale_down(image);
    let width = image.width();
    let height = image.height();
    let bytes = encode_jpeg(&image)?;
    Ok(PreparedImage { data: STANDARD.encode(bytes), width, height })
}

/// Fits the image inside 1600 px on its long side, keeping its aspect.
fn scale_down(image: DynamicImage) -> DynamicImage {
    if image.width() > MAX_LONG_SIDE || image.height() > MAX_LONG_SIDE {
        image.resize(MAX_LONG_SIDE, MAX_LONG_SIDE, FilterType::Lanczos3)
    } else {
        image
    }
}

fn decode(bytes: &[u8]) -> Result<DynamicImage, AppError> {
    let format = image::guess_format(bytes)
        .map_err(|_| AppError::invalid("That file is not a PNG, JPEG or WebP image"))?;
    if !matches!(format, image::ImageFormat::Png | image::ImageFormat::Jpeg | image::ImageFormat::WebP) {
        return Err(AppError::invalid("That file is not a PNG, JPEG or WebP image"));
    }
    image::load_from_memory(bytes).map_err(|_| AppError::invalid("That image could not be read"))
}

fn encode_jpeg(image: &DynamicImage) -> Result<Vec<u8>, AppError> {
    let rgb = image.to_rgb8();
    let mut bytes = Vec::new();
    let mut cursor = Cursor::new(&mut bytes);
    image::codecs::jpeg::JpegEncoder::new_with_quality(&mut cursor, JPEG_QUALITY)
        .write_image(rgb.as_raw(), rgb.width(), rgb.height(), ExtendedColorType::Rgb8)
        .map_err(|error| AppError::storage(format!("Could not write the image: {error}")))?;
    Ok(bytes)
}

fn write_thumb(
    images_dir: &Path,
    id: i64,
    image: &DynamicImage,
    x: u32,
    y: u32,
    size: u32,
) -> Result<String, AppError> {
    let thumb = image.crop_imm(x, y, size, size).resize_exact(THUMB_SIDE, THUMB_SIDE, FilterType::Lanczos3);
    let bytes = encode_jpeg(&thumb)?;
    fs::create_dir_all(images_dir)
        .map_err(|error| AppError::storage(format!("Could not create {}: {error}", images_dir.display())))?;
    fs::write(thumb_path(images_dir, id), &bytes)
        .map_err(|error| AppError::storage(format!("Could not save the thumbnail: {error}")))?;
    Ok(STANDARD.encode(bytes))
}

fn read_original(images_dir: &Path, id: i64) -> Result<Vec<u8>, AppError> {
    let path = original_path(images_dir, id);
    fs::read(&path).map_err(|error| AppError::storage(format!("Could not read {}: {error}", path.display())))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::error::ErrorKind;
    use image::{DynamicImage, ImageFormat, Rgb, RgbImage};
    use std::io::Cursor;
    use tempfile::tempdir;

    const PHOTO_PNG: &[u8] = include_bytes!("../../features/fixtures/profile-photo.png");
    const PHOTO_JPEG: &[u8] = include_bytes!("../../features/fixtures/profile-photo.jpg");
    const PHOTO_WEBP: &[u8] = include_bytes!("../../features/fixtures/profile-photo.webp");

    fn sample(width: u32, height: u32) -> DynamicImage {
        DynamicImage::ImageRgb8(RgbImage::from_fn(width, height, |x, y| {
            Rgb([(x % 256) as u8, (y % 256) as u8, ((x + y) % 256) as u8])
        }))
    }

    fn png(image: &DynamicImage) -> Vec<u8> {
        let mut bytes = Vec::new();
        image.write_to(&mut Cursor::new(&mut bytes), ImageFormat::Png).unwrap();
        bytes
    }

    #[test]
    fn decodes_png_jpeg_and_webp() {
        for bytes in [PHOTO_PNG, PHOTO_JPEG, PHOTO_WEBP] {
            let prepared = prepare(bytes).unwrap();
            assert_eq!((prepared.width, prepared.height), (800, 600));
            assert!(!prepared.data.is_empty());
        }
    }

    #[test]
    fn scales_the_long_side_to_1600() {
        let prepared = prepare(&png(&sample(2000, 1000))).unwrap();
        assert_eq!((prepared.width, prepared.height), (1600, 800));

        let tall = prepare(&png(&sample(400, 2400))).unwrap();
        assert_eq!((tall.width, tall.height), (267, 1600));
    }

    #[test]
    fn cuts_a_512_square_thumbnail_from_the_crop() {
        let dir = tempdir().unwrap();
        let prepared = prepare(PHOTO_PNG).unwrap();
        let crop = Crop { x: 0.1, y: 0.2, size: 0.5 };
        let image = store(dir.path(), PROFILE_IMAGE_ID, &prepared.data, crop).unwrap();

        assert!(original_path(dir.path(), PROFILE_IMAGE_ID).exists());
        assert!(thumb_path(dir.path(), PROFILE_IMAGE_ID).exists());
        let thumb = image::load_from_memory(&STANDARD.decode(&image.thumb).unwrap()).unwrap();
        assert_eq!((thumb.width(), thumb.height()), (THUMB_SIDE, THUMB_SIDE));
        assert_eq!(image.crop_x, 0.1);
        assert_eq!(image.crop_size, 0.5);
    }

    #[test]
    fn refuses_a_crop_outside_the_image() {
        let dir = tempdir().unwrap();
        let prepared = prepare(PHOTO_PNG).unwrap();

        let error = store(
            dir.path(),
            PROFILE_IMAGE_ID,
            &prepared.data,
            Crop { x: 0.9, y: 0.0, size: 0.5 },
        )
        .unwrap_err();
        assert!(error.message.contains("outside the image"), "{}", error.message);
        assert!(!original_path(dir.path(), PROFILE_IMAGE_ID).exists());
    }

    #[test]
    fn refuses_a_crop_below_the_minimum_share() {
        let dir = tempdir().unwrap();
        let prepared = prepare(PHOTO_PNG).unwrap();

        let error = store(
            dir.path(),
            PROFILE_IMAGE_ID,
            &prepared.data,
            Crop { x: 0.0, y: 0.0, size: 0.05 },
        )
        .unwrap_err();
        assert_eq!(error.kind, ErrorKind::Invalid);
        assert!(error.message.contains("too small"), "{}", error.message);
        assert!(!original_path(dir.path(), PROFILE_IMAGE_ID).exists());

        store(
            dir.path(),
            PROFILE_IMAGE_ID,
            &prepared.data,
            Crop { x: 0.0, y: 0.0, size: MIN_CROP_SHARE },
        )
        .unwrap();
    }

    #[test]
    fn refuses_data_that_is_not_an_image() {
        let error = prepare(b"this is not a picture").unwrap_err();
        assert_eq!(error.kind, ErrorKind::Invalid);
        assert!(error.message.contains("not a PNG"), "{}", error.message);
    }

    #[test]
    fn clearing_removes_every_file_and_ignores_a_missing_folder() {
        let dir = tempdir().unwrap();
        let prepared = prepare(PHOTO_PNG).unwrap();
        store(dir.path(), PROFILE_IMAGE_ID, &prepared.data, default_crop(800, 600)).unwrap();

        clear(dir.path()).unwrap();
        assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 0);
        clear(&dir.path().join("missing")).unwrap();
    }

    #[test]
    fn deleting_the_profile_image_deletes_its_files() {
        let dir = tempdir().unwrap();
        let prepared = prepare(PHOTO_PNG).unwrap();
        store(dir.path(), PROFILE_IMAGE_ID, &prepared.data, default_crop(800, 600)).unwrap();

        delete(dir.path(), PROFILE_IMAGE_ID).unwrap();
        assert!(!original_path(dir.path(), PROFILE_IMAGE_ID).exists());
        assert!(!thumb_path(dir.path(), PROFILE_IMAGE_ID).exists());
        // A second delete is fine.
        delete(dir.path(), PROFILE_IMAGE_ID).unwrap();
    }
}
