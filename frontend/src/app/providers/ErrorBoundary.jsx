import { Component } from 'react';

/**
 * Az alkalmazás legfelső hibahatára: egy renderelési hiba nem üríti ki
 * a teljes oldalt, hanem rövid, olvasható hibaüzenetet ad.
 */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('[QuantiMate] Renderelési hiba:', error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <div role="alert" style={{ padding: 32, fontFamily: 'var(--qm-font-mono)' }}>
          <h1 style={{ fontSize: 16, letterSpacing: '0.1em' }}>SYSTEM FAULT</h1>
          <p style={{ color: 'var(--qm-text-muted)' }}>Váratlan hiba történt. Töltsd újra az oldalt.</p>
        </div>
      );
    }
    return this.props.children;
  }
}
