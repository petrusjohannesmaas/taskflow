package output

import (
	"fmt"
	"strings"
)

// Greet formats and prints a welcome message
func Greet(name string) {
	fmt.Printf("Hello, %sWelcome to PwdMgmt!\n", strings.TrimSpace(name))
}
