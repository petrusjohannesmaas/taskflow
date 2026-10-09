package main

import (
	"github.com/petrusjohannesmaas/knipmes/pwdmgmt/input"
	"github.com/petrusjohannesmaas/knipmes/pwdmgmt/output"
)

func main() {
	name := input.GetInput("Enter your name: ")
	output.Greet(name)
}
