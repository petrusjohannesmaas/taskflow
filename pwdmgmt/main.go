package main

import (
	"github.com/petrusjohannesmaas/pwdmgmt/input"
	"github.com/petrusjohannesmaas/pwdmgmt/output"
)

func main() {
	name := input.GetInput("Enter your name: ")
	output.Greet(name)
}
