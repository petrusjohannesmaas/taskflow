import type { Component } from 'svelte';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type IconComponent = Component<any>;

export type ModuleInfo = {
  id: string;
  title: string;
  icon: IconComponent;
};
