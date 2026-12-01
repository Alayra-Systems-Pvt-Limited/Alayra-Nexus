import { useLocation } from 'preact-iso';
import { clsx } from 'clsx';
import { SECTIONS, sectionByPath, type Section } from '../nav';
import { href, appPath } from '../base';
import { useBranding } from '../hooks/useBranding';
import s from './shell.module.css';

// The product's own name and vendor line. Named once so a rename is one edit, not a hunt through
// three string literals that must agree.
const PRODUCT_NAME  = 'Alayra Nexus';
const VENDOR_SUFFIX = 'by Alayra Systems';

// The version of the gateway this dashboard was built with, injected from the root package.json at
// build time (vite.config.ts). Never a literal: one sat here at 1.3.2 while the package moved on.
export const GATEWAY_VERSION = __NEXUS_VERSION__;

function NavLink({ section, activeId }: { section: Section; activeId?: string }) {
  const Icon = section.icon;
  return (
    <a
      href={href(section.path)}
      class={clsx(s.navItem, activeId === section.id && s.navActive)}
      aria-current={activeId === section.id ? 'page' : undefined}
    >
      <Icon size={17} />
      <span>{section.label}</span>
    </a>
  );
}

export function Sidebar({ open = false }: { open?: boolean }) {
  const { path } = useLocation();
  // The router hands back the raw pathname, which under a sub-path deployment still carries the
  // mount prefix; strip it before matching so the active item highlights in the demo too.
  const activeId = sectionByPath(appPath(path))?.id;
  const workspace = SECTIONS.filter((x) => x.group === 'workspace');
  const system = SECTIONS.filter((x) => x.group === 'system');

  // Operator branding (P7.11) takes the headline; the product name moves to the line beneath rather
  // than disappearing, so a white-labelled console still says what it is. Unset → the product's own
  // mark and name, exactly as before.
  const brand = useBranding();
  const name  = brand.companyName || PRODUCT_NAME;

  return (
    <aside class={clsx(s.sidebar, open && s.sidebarOpen)}>
      <a href={href('/')} class={s.brand} aria-label={`${name} — Overview`}>
        <img class={s.brandMark} src={brand.logoDataUri || href('/logo.svg')} width="26" height="26" alt="" />
        <span>
          <div class={s.brandText}>{name}</div>
          <div class={s.brandBy}>{brand.companyName ? PRODUCT_NAME : VENDOR_SUFFIX}</div>
        </span>
      </a>

      <nav class={s.navGroup} aria-label="Primary">
        {workspace.map((sec) => <NavLink key={sec.id} section={sec} activeId={activeId} />)}
      </nav>

      <div class={s.navDivider} />

      <nav class={s.navGroup} aria-label="System">
        {system.map((sec) => <NavLink key={sec.id} section={sec} activeId={activeId} />)}
      </nav>

      <div class={s.navSpacer} />
      <div class={s.navFoot}>{PRODUCT_NAME}™ · v{GATEWAY_VERSION}</div>
    </aside>
  );
}
