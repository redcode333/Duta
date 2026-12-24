import * as Dialog from "@radix-ui/react-dialog";
import * as Select from "@radix-ui/react-select";
import qrcode from "qrcode-generator";
import { useMemo, type ReactNode } from "react";

const PATHS = {
  plus: <path d="M12 5v14M5 12h14" />,
  back: <path d="M15 5l-7 7 7 7" />,
  qr: (
    <>
      <rect x="4" y="4" width="6" height="6" rx="1" />
      <rect x="14" y="4" width="6" height="6" rx="1" />
      <rect x="4" y="14" width="6" height="6" rx="1" />
      <path d="M14 14h2v2M20 14v6h-6v-2" />
    </>
  ),
  people: (
    <>
      <circle cx="9" cy="8.5" r="3.2" />
      <path d="M3 19c.6-3.3 3-5 6-5s5.4 1.7 6 5M16 5.7a3.2 3.2 0 0 1 0 5.6M18 14.5c1.7.8 2.7 2.3 3 4.5" />
    </>
  ),
  down: <path d="M7 10l5 5 5-5" />,
  lock: (
    <>
      <rect x="5" y="11" width="14" height="9" rx="2.5" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </>
  ),
  mic: (
    <>
      <rect x="9" y="3.5" width="6" height="11" rx="3" />
      <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" />
    </>
  ),
  up: <path d="M12 19V5M6 11l6-6 6 6" />,
  search: (
    <>
      <circle cx="11" cy="11" r="6" />
      <path d="M20 20l-4.5-4.5" />
    </>
  ),
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  dots: <path d="M6 12h.01M12 12h.01M18 12h.01" />,
  play: <path d="M8 5.5v13l11-6.5z" fill="currentColor" stroke="none" />,
};

export function Icon({ name, size = 20 }: { name: keyof typeof PATHS; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[name]}
    </svg>
  );
}

const TONES = ["#2f5c8f", "#2f6b4a", "#8f3417", "#5b4a52", "#7a5a12", "#1f6b70", "#8a3f4d"];

export function Avatar({ name }: { name: string }) {
  const tone = TONES[[...name].reduce((all, c) => (all * 57 + c.codePointAt(0)!) % 9973, 7) % TONES.length];
  return (
    <span className="av" style={{ background: tone }} aria-hidden="true">
      {[...name][0]?.toUpperCase()}
    </span>
  );
}

// Dark on light with a four-square quiet border, so it scans from paper and glass.
export function Qr({ url, label }: { url: string; label: string }) {
  const { size, path } = useMemo(() => {
    const code = qrcode(0, "M");
    code.addData(url);
    code.make();
    const count = code.getModuleCount();
    let d = "";
    for (let y = 0; y < count; y++) {
      for (let x = 0; x < count; x++) if (code.isDark(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`;
    }
    return { size: count + 8, path: d };
  }, [url]);
  return (
    <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} data-url={url} shapeRendering="crispEdges">
      <rect width={size} height={size} fill="#fffaf1" />
      <path d={path} fill="#2a2024" />
    </svg>
  );
}

export function Modal({ open, onClose, title, closeLabel, children, dir }: { open: boolean; onClose: () => void; title: string; closeLabel: string; children: ReactNode; dir: string }) {
  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="shade" />
        <Dialog.Content className="dialog" aria-describedby={undefined} dir={dir}>
          <Dialog.Title asChild>
            <h2>{title}</h2>
          </Dialog.Title>
          {children}
          <div className="actions">
            <Dialog.Close className="btn q">{closeLabel}</Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function Choice<V extends string>({ value, options, onChange, label, disabled, dir }: { value: V; options: { value: V; label: string }[]; onChange: (v: V) => void; label: string; disabled?: boolean; dir: "ltr" | "rtl" }) {
  return (
    <Select.Root value={value} onValueChange={(v) => onChange(v as V)} disabled={disabled} dir={dir}>
      <Select.Trigger className="trigger" aria-label={label}>
        <Select.Value />
        <Select.Icon>
          <Icon name="down" size={16} />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content className="menu" position="popper" sideOffset={4}>
          <Select.Viewport>
            {options.map((o) => (
              <Select.Item key={o.value} value={o.value} className="item">
                <Select.ItemText>{o.label}</Select.ItemText>
              </Select.Item>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}
