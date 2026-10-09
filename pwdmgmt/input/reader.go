package input

import (
	"bufio"
	"os"
)

// GetInput prompts the user and returns the input string
func GetInput(prompt string) string {
	reader := bufio.NewReader(os.Stdin)
	print(prompt)
	text, _ := reader.ReadString('\n')
	return text
}
