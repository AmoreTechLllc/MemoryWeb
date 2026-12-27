import { Component, type ReactNode } from "react";

/** Keeps a fault in one part to that part: without it, React takes the whole app off the screen. */
export default class Contained extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
