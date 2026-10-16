import type { Component } from 'svelte';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type IconComponent = Component<any>;

export type SubFeature = {
  id: string;
  name: string;
  icon: IconComponent;
  // Loads the sub-feature's component, which receives the sub-feature as a prop.
  load: () => Promise<{ default: Component<{ subFeature: SubFeature }> }>;
};

export type ModuleInfo = {
  id: string;
  title: string;
  icon: IconComponent;
  subFeatures: SubFeature[];
};

// The last button on a pill, drawn after a divider. It is a real button, so
// Enter and a click work on it without the shell handling them.
export type PillAction = {
  name: string;
  icon: IconComponent;
  onclick: () => void;
};
