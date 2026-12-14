import { useEffect, useMemo, useState } from "react";
import { useT } from "../i18n";
import { useSchematicStore } from "../store";
import type { DeviceData, NetzwerkVlan } from "../types";
import { profilKatalog, vonDerIt } from "../netzwerk";

/**
 * FACE: the drawing's VLAN table (SPEC-netzwerk-vlan.md, A). Ports point at a VLAN by its key;
 * the number, subnet and the rest the customer's IT supplies, through Odoo. Values that came
 * from the IT are locked here — they are changed in Odoo and fetched back.
 */
export default function NetzwerkDialog({ onClose }: { onClose: () => void }) {
  const t = useT();
  const netz = useSchematicStore((s) => s.netzwerk);
  const nodes = useSchematicStore((s) => s.nodes);
  const addVlan = useSchematicStore((s) => s.addNetzwerkVlan);
  const updateVlan = useSchematicStore((s) => s.updateNetzwerkVlan);
  const removeVlan = useSchematicStore((s) => s.removeNetzwerkVlan);
  const addStandard = useSchematicStore((s) => s.addStandardVlans);
  const setSettings = useSchematicStore((s) => s.setNetzwerkEinstellungen);
  const katalog = profilKatalog(netz);
  const [neuesProfil, setNeuesProfil] = useState(katalog[0]?.code ?? "steuerung");

  const portsJeVlan = useMemo(() => {
    const m = new Map<string, number>();
    for (const n of nodes) {
      if (n.type !== "device") continue;
      for (const p of (n.data as DeviceData).ports) {
        const k = p.networkConfig?.vlanKey;
        if (k) m.set(k, (m.get(k) ?? 0) + 1);
      }
    }
    return m;
  }, [nodes]);

  const cell = "px-1 py-0.5";
  const input =
    "w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-1 py-0.5 text-[11px] text-[var(--color-text-heading)] outline-none focus:border-blue-500 disabled:opacity-60 disabled:cursor-not-allowed";
  const label = "block text-[10px] uppercase tracking-wider text-[var(--color-text-muted)] mb-1";
  const itTitel = t("From the IT, change it in Odoo");

  const set = (v: NetzwerkVlan, patch: Partial<NetzwerkVlan>) => updateVlan(v.key, patch);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/30"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
      data-testid="netzwerk-dialog"
    >
      <div className="bg-white border border-[var(--color-border)] rounded-lg shadow-2xl w-[1180px] max-w-[96vw] max-h-[86vh] flex flex-col">
        <div className="px-4 py-3 border-b border-[var(--color-border)] flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[var(--color-text-heading)]">{t("Network")}</h2>
          <button onClick={onClose} className="text-[var(--color-text-muted)] hover:text-[var(--color-text-heading)] text-lg leading-none cursor-pointer">&times;</button>
        </div>

        <div className="p-4 space-y-4 overflow-y-auto">
          <p className="text-[11px] text-[var(--color-text-muted)] leading-relaxed">
            {t("The VLANs of this drawing. Ports point at a VLAN by its key, never by its number: when the IT changes a number, every port and switch follows. Odoo reads this table and sends it to the customer's IT; what the IT answers comes back here, locked.")}
          </p>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={addStandard}
              className="px-3 py-1 text-xs rounded border border-blue-400 bg-blue-50 text-blue-700 hover:bg-blue-100 cursor-pointer"
              title={t("Adds Steuerung, Dante Primary, Kamera and Management (and JAP when the drawing has JAP devices), then puts every network port without a VLAN into its VLAN.")}
            >
              {t("Standard VLANs")}
            </button>
            <span className="text-[var(--color-text-muted)] text-xs">·</span>
            <select className={`${input} w-auto`} value={neuesProfil} onChange={(e) => setNeuesProfil(e.target.value)} aria-label={t("Profile")}>
              {katalog.map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}
            </select>
            <button onClick={() => addVlan(neuesProfil)} className="px-3 py-1 text-xs rounded border border-[var(--color-border)] hover:bg-[var(--color-surface)] cursor-pointer">
              {t("Add VLAN")}
            </button>
            {netz.odooProfile && (
              <span className="text-[10px] text-[var(--color-text-muted)]">{t("Profiles from Odoo, {date}", { date: netz.odooProfile.abgerufen.slice(0, 10) })}</span>
            )}
          </div>

          {netz.vlans.length === 0 ? (
            <p className="text-xs text-[var(--color-text-muted)] italic">{t("No VLANs yet. Until there are, ports are not put into VLANs by themselves.")}</p>
          ) : (
            <table className="w-full text-[11px] border-collapse">
              <thead>
                <tr className="text-left text-[10px] uppercase tracking-wider text-[var(--color-text-muted)] border-b border-[var(--color-border)]">
                  <th className={cell}>{t("Name")}</th>
                  <th className={cell}>{t("Profile")}</th>
                  <th className={cell}>{t("Key")}</th>
                  <th className={`${cell} w-16`}>{t("No.")}</th>
                  <th className={cell}>{t("Subnet")}</th>
                  <th className={cell}>{t("Gateway")}</th>
                  <th className={cell}>{t("DHCP")}</th>
                  <th className={cell}>{t("Fixed IPs")}</th>
                  <th className={cell}>{t("DNS")}</th>
                  <th className={cell}>{t("NTP")}</th>
                  <th className={cell} title={t("Internet outbound")}>{t("Internet")}</th>
                  <th className={cell} title={t("No own VLAN: runs in the customer's existing network")}>{t("Existing")}</th>
                  <th className={cell}>{t("Source")}</th>
                  <th className={cell}>{t("Ports")}</th>
                  <th className={cell}></th>
                </tr>
              </thead>
              <tbody>
                {netz.vlans.map((v) => {
                  const gesperrt = vonDerIt(v);
                  const anzahl = portsJeVlan.get(v.key) ?? 0;
                  return (
                    <tr key={v.key} className="border-b border-[var(--color-border)]/50 align-middle" data-vlan-key={v.key}>
                      <td className={cell}><CommitInput className={input} value={v.name} onCommit={(x) => set(v, { name: x || v.name })} /></td>
                      <td className={cell}>
                        <select className={input} value={v.profil} onChange={(e) => set(v, { profil: e.target.value })}>
                          {!katalog.some((p) => p.code === v.profil) && <option value={v.profil}>{v.profil}?</option>}
                          {katalog.map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}
                        </select>
                      </td>
                      <td className={`${cell} font-mono text-[10px] text-[var(--color-text-muted)]`}>{v.key}</td>
                      <td className={cell}>
                        <CommitInput className={input} value={v.nummer !== undefined ? String(v.nummer) : ""} disabled={gesperrt} title={gesperrt ? itTitel : undefined}
                          onCommit={(x) => { const n = Number(x); set(v, { nummer: x && Number.isInteger(n) && n >= 1 && n <= 4094 ? n : undefined }); }} />
                      </td>
                      <td className={cell}><CommitInput className={input} value={v.subnetz ?? ""} placeholder="10.0.10.0/24" disabled={gesperrt} title={gesperrt ? itTitel : undefined} onCommit={(x) => set(v, { subnetz: x || undefined })} /></td>
                      <td className={cell}><CommitInput className={input} value={v.gateway ?? ""} disabled={gesperrt} title={gesperrt ? itTitel : undefined} onCommit={(x) => set(v, { gateway: x || undefined })} /></td>
                      <td className={cell}>
                        <select className={input} value={v.dhcp ?? ""} disabled={gesperrt} title={gesperrt ? itTitel : undefined} onChange={(e) => set(v, { dhcp: (e.target.value || undefined) as NetzwerkVlan["dhcp"] })}>
                          <option value="">—</option>
                          <option value="kunde">{t("Customer IT")}</option>
                          <option value="face">FACE</option>
                          <option value="keins">{t("No DHCP")}</option>
                          <option value="statisch">{t("Static")}</option>
                        </select>
                      </td>
                      <td className={cell}><CommitInput className={input} value={v.festeIps ?? ""} placeholder=".2–.49" disabled={gesperrt} title={gesperrt ? itTitel : undefined} onCommit={(x) => set(v, { festeIps: x || undefined })} /></td>
                      <td className={cell}><CommitInput className={input} value={v.dns ?? ""} disabled={gesperrt} title={gesperrt ? itTitel : undefined} onCommit={(x) => set(v, { dns: x || undefined })} /></td>
                      <td className={cell}><CommitInput className={input} value={v.ntp ?? ""} disabled={gesperrt} title={gesperrt ? itTitel : undefined} onCommit={(x) => set(v, { ntp: x || undefined })} /></td>
                      <td className={`${cell} text-center`}><input type="checkbox" checked={!!v.internet} onChange={(e) => set(v, { internet: e.target.checked || undefined })} /></td>
                      <td className={`${cell} text-center`}><input type="checkbox" checked={!!v.bestehendesNetz} onChange={(e) => set(v, { bestehendesNetz: e.target.checked || undefined })} /></td>
                      <td className={`${cell} whitespace-nowrap`} title={gesperrt ? itTitel : undefined}>
                        {v.quelle === "it" ? t("IT") : v.quelle === "face" ? "FACE" : t("Suggestion")}
                        {v.bestaetigtIt ? " ✓" : ""}
                      </td>
                      <td className={`${cell} text-right tabular-nums`}>{anzahl}</td>
                      <td className={cell}>
                        <button
                          onClick={() => removeVlan(v.key)}
                          disabled={anzahl > 0}
                          title={anzahl > 0 ? t("Ports still use this VLAN") : t("Remove VLAN")}
                          className="text-[var(--color-text-muted)] hover:text-red-600 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                        >
                          &times;
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          <div className="grid grid-cols-3 gap-4 pt-2 border-t border-[var(--color-border)]">
            <div>
              <label className={label}>{t("JAP operation")}</label>
              <select className={input} value={netz.japBetrieb ?? "multicast"} onChange={(e) => setSettings({ japBetrieb: e.target.value === "vlan" ? "vlan" : undefined })}>
                <option value="multicast">{t("Multicast (JAP VLAN on the network's switches)")}</option>
                <option value="vlan">{t("VLAN switching (own JAP switches, AMP)")}</option>
              </select>
            </div>
            <div>
              <label className={label}>{t("Routing between VLANs")}</label>
              <select className={input} value={netz.routing ?? ""} onChange={(e) => setSettings({ routing: (e.target.value || undefined) as "any_to_any" | "eingeschraenkt" | undefined })}>
                <option value="">—</option>
                <option value="any_to_any">{t("Any to any")}</option>
                <option value="eingeschraenkt">{t("Restricted")}</option>
              </select>
              <CommitInput className={`${input} mt-1`} value={netz.routingNotiz ?? ""} placeholder={t("Note on routing")} onCommit={(x) => setSettings({ routingNotiz: x || undefined })} />
            </div>
            <div>
              <label className={label}>{t("Wi-Fi of the control panels, native in")}</label>
              <select className={input} value={netz.wlanNativIn ?? ""} onChange={(e) => setSettings({ wlanNativIn: e.target.value || undefined })}>
                <option value="">{t("Steuerung (standard)")}</option>
                {netz.vlans.map((v) => <option key={v.key} value={v.key}>{v.name}</option>)}
              </select>
            </div>
            <div>
              <label className={label}>{t("Unused switch ports")}</label>
              <select className={input} value={netz.freiePorts ?? "aus"} onChange={(e) => setSettings({ freiePorts: e.target.value === "steuerung" ? "steuerung" : undefined })}>
                <option value="aus">{t("Off")}</option>
                <option value="steuerung">{t("Reserve in Steuerung")}</option>
              </select>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** A text field that writes on blur or Enter — one undo step per edit, not per keystroke. */
function CommitInput({ value, onCommit, ...rest }: { value: string; onCommit: (v: string) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">) {
  const [draft, setDraft] = useState(value);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- follow the store when it changes underneath
  useEffect(() => setDraft(value), [value]);
  const commit = () => { if (draft.trim() !== value) onCommit(draft.trim()); };
  return (
    <input
      {...rest}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        if (e.key === "Escape") setDraft(value);
      }}
    />
  );
}
