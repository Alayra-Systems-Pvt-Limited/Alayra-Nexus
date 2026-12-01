import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/preact';
import { LocationProvider } from 'preact-iso';
import { Sidebar, GATEWAY_VERSION } from './Sidebar';
import { SECTIONS } from '../nav';
import gatewayPackage from '../../../package.json';

describe('Sidebar', () => {
  it('renders every section from the information architecture', () => {
    render(<LocationProvider><Sidebar /></LocationProvider>);
    for (const section of SECTIONS) {
      expect(screen.getByText(section.label)).toBeInTheDocument();
    }
    expect(screen.queryByText('Enterprise')).not.toBeInTheDocument();
  });

  it('marks the current route active (Overview at /)', () => {
    render(<LocationProvider><Sidebar /></LocationProvider>);
    const overview = screen.getByText('Overview').closest('a');
    expect(overview).toHaveAttribute('aria-current', 'page');
  });

  // The footer read "v1.3.2" with the package at 1.8.6, because the number was typed into this component.
  // It now comes from the root package.json at build time; this pins the two together so a literal
  // can never creep back in unnoticed.
  it('shows the version of the gateway package it was built with', () => {
    expect(GATEWAY_VERSION).toBe(gatewayPackage.version);
    expect(gatewayPackage.version).toMatch(/^\d+\.\d+\.\d+/);
    render(<LocationProvider><Sidebar /></LocationProvider>);
    expect(screen.getByText(`Alayra Nexus™ · v${gatewayPackage.version}`)).toBeInTheDocument();
  });
});
