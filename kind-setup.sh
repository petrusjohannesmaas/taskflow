#!/bin/bash
set -e

echo "🚧 Installing Kind..."
go install sigs.k8s.io/kind@v0.29.0

# Make sure the go bin path is in the environment
GOPATH=$(go env GOPATH)
BIN_PATH="$GOPATH/bin"
echo "export PATH=$BIN_PATH:\$PATH" >> /home/vagrant/.bashrc
export PATH=$BIN_PATH:$PATH

echo "✅ Kind installed: $(kind version)"

echo "🚧 Creating Kind cluster..."
kind create cluster

echo "✅ Cluster created."
echo "🥳 Kind setup complete!"
