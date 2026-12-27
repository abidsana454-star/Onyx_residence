import { Component, type ReactNode } from "react";

type Props = { children: ReactNode; fallback: (error: unknown, reset: () => void) => ReactNode };
type State = { error: unknown | null };

/** Last-resort boundary for errors thrown outside the router (e.g. providers). */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: unknown): State {
    return { error };
  }

  componentDidCatch(error: unknown) {
    console.error("[Onyx Renders] Uncaught error:", error);
  }

  reset = () => this.setState({ error: null });

  render() {
    if (this.state.error) return this.props.fallback(this.state.error, this.reset);
    return this.props.children;
  }
}
