/** Egységes oldalfejléc: felső címke, cím, opcionális leírás és jobb oldali vezérlők. */
export default function PageHeader({ eyebrow, title, description, actions }) {
  return (
    <header className="qm-page-header">
      <div>
        {eyebrow && <p className="qm-page-header__eyebrow">{eyebrow}</p>}
        <h1 className="qm-page-header__title">{title}</h1>
        {description && <p className="qm-page-header__description">{description}</p>}
      </div>
      {actions && <div className="qm-page-header__actions">{actions}</div>}
    </header>
  );
}
