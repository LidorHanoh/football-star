"use client";

import { Component, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

/**
 * If a screen breaks, the game doesn't: the save is untouched, you get a
 * button back to where you were instead of a blank page.
 */
export class CareerErrorBoundary extends Component<{ children: ReactNode; title: string; text: string; again: string; resetKey?: string }, { error: boolean; key?: string }> {
  state: { error: boolean; key?: string } = { error: false, key: this.props.resetKey };

  static getDerivedStateFromError() {
    return { error: true };
  }

  static getDerivedStateFromProps(props: { resetKey?: string }, state: { error: boolean; key?: string }) {
    // Moving on to another screen clears the error.
    return props.resetKey !== state.key ? { error: false, key: props.resetKey } : null;
  }

  componentDidCatch(error: unknown) {
    console.error("career screen crashed", error);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" className="mx-auto grid max-w-md gap-3 px-4 py-16 text-center">
        <p className="text-5xl" aria-hidden>
          🩹
        </p>
        <h2 className="font-heading text-2xl font-black">{this.props.title}</h2>
        <p className="text-sm text-muted-foreground">{this.props.text}</p>
        <Button size="lg" className="h-14" onClick={() => this.setState({ error: false })}>
          {this.props.again}
        </Button>
      </div>
    );
  }
}
