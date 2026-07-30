/**
 * Reference diagrams.
 *
 * The originals used `markerEnd="url(#arrow)"` without ever defining the
 * `<marker>`, so every arrowhead silently failed to render, and each diagram
 * was gated on a hard-coded `selectedDoc.number === 2` check. These are typed
 * components keyed off the document's `diagram` field, with real markers and
 * accessible titles.
 */

const INK = 'oklch(21% 0.02 255)';
const MUTED = 'oklch(55% 0.015 255)';
const LINE = 'oklch(86% 0.008 255)';
const SURFACE = 'oklch(100% 0 0)';

function ArrowDefs({ id, color }: { id: string; color: string }) {
  return (
    <defs>
      <marker
        id={id}
        viewBox="0 0 10 10"
        refX="9"
        refY="5"
        markerWidth="6"
        markerHeight="6"
        orient="auto-start-reverse"
      >
        <path d="M 0 0 L 10 5 L 0 10 z" fill={color} />
      </marker>
    </defs>
  );
}

function Node({
  x,
  y,
  width = 132,
  height = 56,
  label,
  sublabel,
  accent,
}: {
  x: number;
  y: number;
  width?: number;
  height?: number;
  label: string;
  sublabel?: string;
  accent: string;
}) {
  return (
    <g>
      <rect
        x={x}
        y={y}
        width={width}
        height={height}
        rx={10}
        fill={SURFACE}
        stroke={accent}
        strokeWidth={1.75}
      />
      <text
        x={x + width / 2}
        y={y + (sublabel ? height / 2 - 3 : height / 2 + 4)}
        fill={INK}
        fontSize={12}
        fontWeight={600}
        textAnchor="middle"
      >
        {label}
      </text>
      {sublabel && (
        <text
          x={x + width / 2}
          y={y + height / 2 + 13}
          fill={MUTED}
          fontSize={10}
          textAnchor="middle"
        >
          {sublabel}
        </text>
      )}
    </g>
  );
}

export function ArchitectureDiagram() {
  return (
    <svg
      role="img"
      aria-label="System architecture: web client to Express API, backed by PostgreSQL, Entra ID and the Gemini analysis service"
      viewBox="0 0 720 250"
      className="h-auto w-full min-w-[640px]"
    >
      <ArrowDefs id="arch-arrow" color={MUTED} />
      <Node x={16} y={97} label="Web client" sublabel="React 19 · Vite" accent="oklch(53% 0.19 258)" />
      <line
        x1={152}
        y1={125}
        x2={218}
        y2={125}
        stroke={MUTED}
        strokeWidth={1.5}
        markerEnd="url(#arch-arrow)"
      />
      <Node
        x={222}
        y={97}
        label="Express API"
        sublabel="Server-side secrets"
        accent="oklch(56% 0.13 165)"
      />
      <line x1={358} y1={125} x2={400} y2={45} stroke={LINE} strokeWidth={1.5} markerEnd="url(#arch-arrow)" />
      <line x1={358} y1={125} x2={400} y2={125} stroke={LINE} strokeWidth={1.5} markerEnd="url(#arch-arrow)" />
      <line x1={358} y1={125} x2={400} y2={205} stroke={LINE} strokeWidth={1.5} markerEnd="url(#arch-arrow)" />
      <Node x={404} y={18} width={150} height={52} label="PostgreSQL" sublabel="Encrypted at rest" accent="oklch(66% 0.15 65)" />
      <Node x={404} y={99} width={150} height={52} label="Entra ID · RBAC" sublabel="Row-level scoping" accent="oklch(52% 0.2 300)" />
      <Node x={404} y={180} width={150} height={52} label="Gemini analysis" sublabel="Key never leaves server" accent="oklch(55% 0.21 25)" />
      <text x={580} y={48} fill={MUTED} fontSize={10}>
        Audit chain persisted
      </text>
      <text x={580} y={129} fill={MUTED} fontSize={10}>
        Persona → permissions
      </text>
      <text x={580} y={210} fill={MUTED} fontSize={10}>
        Decision support only
      </text>
    </svg>
  );
}

export function TraceabilityDiagram() {
  const steps = [
    { label: 'Clinic visit', accent: 'oklch(53% 0.19 258)' },
    { label: 'Physician sign-off', accent: 'oklch(52% 0.2 300)' },
    { label: 'SHA-256 seal', accent: 'oklch(66% 0.15 65)' },
    { label: 'HSE notified', accent: 'oklch(55% 0.21 25)' },
  ];

  return (
    <svg
      role="img"
      aria-label="Traceability flow: clinic visit, physician sign-off, cryptographic seal, HSE notification"
      viewBox="0 0 720 130"
      className="h-auto w-full min-w-[640px]"
    >
      <ArrowDefs id="trace-arrow" color={MUTED} />
      {steps.map((step, index) => {
        const cx = 80 + index * 180;
        return (
          <g key={step.label}>
            <circle cx={cx} cy={58} r={30} fill={SURFACE} stroke={step.accent} strokeWidth={2} />
            <text x={cx} y={63} fill={INK} fontSize={13} fontWeight={700} textAnchor="middle">
              {index + 1}
            </text>
            <text x={cx} y={110} fill={MUTED} fontSize={11} fontWeight={500} textAnchor="middle">
              {step.label}
            </text>
            {index < steps.length - 1 && (
              <line
                x1={cx + 34}
                y1={58}
                x2={cx + 142}
                y2={58}
                stroke={LINE}
                strokeWidth={1.75}
                markerEnd="url(#trace-arrow)"
              />
            )}
          </g>
        );
      })}
    </svg>
  );
}

export function EntityDiagram() {
  const relations = [
    'MEDICAL_CONDITIONS',
    'CLINIC_VISITS',
    'CALL_ATTEMPTS',
    'ESCALATIONS',
    'AUDIT_LOGS',
  ];

  return (
    <svg
      role="img"
      aria-label="Entity relationships: one worker to many conditions, visits, call attempts, escalations and audit logs"
      viewBox="0 0 720 240"
      className="h-auto w-full min-w-[640px]"
    >
      <ArrowDefs id="er-arrow" color={MUTED} />
      <Node x={20} y={92} width={140} height={56} label="WORKERS" sublabel="Master record" accent="oklch(53% 0.19 258)" />
      {relations.map((relation, index) => {
        const y = 14 + index * 44;
        return (
          <g key={relation}>
            <path
              d={`M 164 120 C 220 120, 220 ${y + 16}, 268 ${y + 16}`}
              fill="none"
              stroke={LINE}
              strokeWidth={1.5}
              markerEnd="url(#er-arrow)"
            />
            <text x={232} y={y + 12} fill={MUTED} fontSize={9} textAnchor="middle">
              1:N
            </text>
            <rect
              x={272}
              y={y}
              width={210}
              height={32}
              rx={7}
              fill={SURFACE}
              stroke={LINE}
              strokeWidth={1.5}
            />
            <text x={286} y={y + 21} fill={INK} fontSize={11} fontWeight={600}>
              {relation}
            </text>
          </g>
        );
      })}
      <text x={500} y={124} fill={MUTED} fontSize={10}>
        Audit entries are append-only and hash-chained
      </text>
    </svg>
  );
}

export function EscalationDiagram() {
  const stages = [
    { label: 'Nurse call', accent: 'oklch(53% 0.19 258)' },
    { label: 'SMS / WhatsApp', accent: 'oklch(52% 0.2 300)' },
    { label: 'Contractor HSE', accent: 'oklch(66% 0.15 65)' },
    { label: 'Agency manager', accent: 'oklch(60% 0.17 45)' },
    { label: 'Gate pass revoked', accent: 'oklch(55% 0.21 25)' },
  ];

  return (
    <svg
      role="img"
      aria-label="Five-stage escalation ladder from nurse call through to gate pass revocation"
      viewBox="0 0 720 120"
      className="h-auto w-full min-w-[640px]"
    >
      <ArrowDefs id="esc-arrow" color={MUTED} />
      {stages.map((stage, index) => {
        const x = 12 + index * 142;
        return (
          <g key={stage.label}>
            <rect x={x} y={34} width={124} height={50} rx={9} fill={SURFACE} stroke={stage.accent} strokeWidth={1.75} />
            <text x={x + 62} y={54} fill={MUTED} fontSize={9} fontWeight={700} textAnchor="middle">
              STAGE {index + 1}
            </text>
            <text x={x + 62} y={70} fill={INK} fontSize={11} fontWeight={600} textAnchor="middle">
              {stage.label}
            </text>
            {index < stages.length - 1 && (
              <line
                x1={x + 128}
                y1={59}
                x2={x + 138}
                y2={59}
                stroke={MUTED}
                strokeWidth={1.5}
                markerEnd="url(#esc-arrow)"
              />
            )}
          </g>
        );
      })}
    </svg>
  );
}
