Vagrant.configure("2") do |config|
  config.vm.box = "alvistack/debian-12"
  config.vm.box_version = "20250517.1.1"

  config.vm.provider "virtualbox" do |vb|
    vb.memory = "4096"
    vb.cpus = 2
  end
  
  config.vm.network "private_network", type: "dhcp"
  
  config.vm.provision "shell", path: "dependencies.sh"
  config.vm.provision "shell", path: "kind-setup.sh"

end
