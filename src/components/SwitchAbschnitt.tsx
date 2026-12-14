import { useMemo, useState } from "react";
import { useT } from "../i18n";
import { useSchematicStore } from "../store";
import type { DeviceData, SwitchGeraetConfig, SwitchPortConfig } from "../types";
import { netzwerkAktiv, profilVon } from "../netzwerk";
import { switchKontext, switchTabelle, vlanAnzeige } from "../switchPorts";

/**
 * FACE: a switch's ports and switch-wide settings in the device editor (SPEC-netzwerk-vlan.md,
 * C and D). Written straight to the drawing (undoable), not to the editor's draft: the automatic
 * derives these from the cabling and keeps them current while the editor is open.
 */
export default function SwitchAbschnitt({ nodeId }: { nodeId: string }) {
  const t = useT();
  const nodes = useSchematicStore((s) => s.nodes);
  const edges = useSchematicStore((s) => s.edges);
  const netz = useSchematicStore((s) => s.netzwerk);
  const setSwitchPort = useSchematicStore((s) => s.setSwitchPort);
  const resetSwitchPorts = useSchematicStore((s) => s.resetSwitchPorts);
  const setSwitchConfig = useSchematicStore((s) => s.setSwitchConfig);
  const [offen, setOffen] = useState(true);
  const node = nodes.find((n) => n.id === nodeId && n.type === "device");
  const cfg: SwitchGeraetConfig = (node?.data as DeviceData | undefined)?.switchConfig ?? {};
  const zeilen = useMemo(() => switchTabelle(switchKontext(nodes, edges, netz), nodeId), [nodes, edges, netz, nodeId]);
  if (!node) return null;

  const input = "bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-1 py-0.5 text-[10px] outline-none focus:border-blue-500";
  const label = "block text-[9px] uppercase tracking-wider text-[var(--color-text-muted)] mb-0.5";
  const multicast = netz.vlans.filter((v) => profilVon(netz, v.profil)?.igmp === "required" || profilVon(netz, v.profil)?.igmp === "optional");
  const manuelle = zeilen.filter((z) => z.manuell).length;
  const setPort = (portId: string, patch: Partial<SwitchPortConfig>) => setSwitchPort(nodeId, portId, patch);

  return (
    <div className="mt-2 border border-[var(--color-border)] rounded" data-testid="switch-abschnitt">
      <button onClick={() => setOffen(!offen)} className="w-full text-left px-2 py-1 text-[11px] font-semibold text-[var(--color-text-heading)] cursor-pointer">
        {offen ? "▾" : "▸"} {t("Switch configuration")}
      </button>
      {offen && (
        <div className="px-2 pb-2 space-y-2">
          <div className="grid grid-cols-3 gap-2">
            <div>
              <span className={label}>{t("Looked after by")}</span>
              <select className={`${input} w-full`} value={cfg.betreutVon ?? "face"} onChange={(e) => setSwitchConfig(nodeId, { betreutVon: e.target.value === "kunde" ? "kunde" : undefined })}>
                <option value="face">FACE</option>
                <option value="kunde">{t("Customer (FACE supplies the settings)")}</option>
              </select>
            </div>
            <div>
              <span className={label}>{t("Management VLAN")}</span>
              <select className={`${input} w-full`} value={cfg.managementVlan ?? ""} onChange={(e) => setSwitchConfig(nodeId, { managementVlan: e.target.value || undefined })}>
                <option value="">{t("— (VLAN Management)")}</option>
                {netz.vlans.map((v) => <option key={v.key} value={v.key}>{vlanAnzeige(netz, v.key)}</option>)}
              </select>
            </div>
            <div>
              <span className={label}>{t("Management IP")}</span>
              <input
                className={`${input} w-full`}
                defaultValue={cfg.managementIp ?? ""}
                key={cfg.managementIp ?? ""}
                onBlur={(e) => { if ((e.target.value.trim() || undefined) !== cfg.managementIp) setSwitchConfig(nodeId, { managementIp: e.target.value.trim() || undefined }); }}
                onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-[var(--color-text)]">
            <span className="text-[var(--color-text-muted)]">{t("IGMP querier for")}:</span>
            {multicast.length === 0 && <span className="text-[var(--color-text-muted)]">—</span>}
            {multicast.map((v) => (
              <label key={v.key} className="flex items-center gap-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={(cfg.igmpQuerierFuer ?? []).includes(v.key)}
                  onChange={(e) => {
                    const alt = cfg.igmpQuerierFuer ?? [];
                    setSwitchConfig(nodeId, { igmpQuerierFuer: e.target.checked ? [...alt, v.key] : alt.filter((k) => k !== v.key) });
                  }}
                />
                {v.name}
              </label>
            ))}
            <label className="flex items-center gap-1 cursor-pointer ml-2">
              <input type="checkbox" checked={!!cfg.jumbo} onChange={(e) => setSwitchConfig(nodeId, { jumbo: e.target.checked })} />
              {t("Jumbo frames")}
            </label>
            <label className="flex items-center gap-1 cursor-pointer">
              <input type="checkbox" checked={!!cfg.japAmp} onChange={(e) => setSwitchConfig(nodeId, { japAmp: e.target.checked })} />
              {t("JAP switch (AMP)")}
            </label>
            {cfg.japAmp && (
              <select className={input} value={cfg.japFamilie ?? ""} onChange={(e) => setSwitchConfig(nodeId, { japFamilie: (e.target.value || undefined) as SwitchGeraetConfig["japFamilie"] })}>
                <option value="">{t("Family —")}</option>
                <option value="luxul">Luxul AMS/XMS/SW</option>
                <option value="netgear">Netgear M4250/M4350</option>
                <option value="tplink">TP-Link SG3428/SG3452</option>
                <option value="cisco">Cisco CBS350/C1300</option>
                <option value="ruckus">Ruckus ICX8200</option>
                <option value="andere">{t("Other (not approved, e.g. UniFi)")}</option>
              </select>
            )}
          </div>

          {cfg.japAmp ? (
            <p className="text-[10px] text-[var(--color-text-muted)] italic">{t("Configured by AMP: no port table. The switch configuration lists only uplink port, uplink IP and the static route.")}</p>
          ) : !netzwerkAktiv(netz) ? (
            <p className="text-[10px] text-[var(--color-text-muted)] italic">{t("The ports are worked out once the drawing has VLANs (Edit > Network (VLANs)...).")}</p>
          ) : (
            <>
              <table className="w-full text-[10px] border-collapse" data-testid="switch-ports">
                <thead>
                  <tr className="text-left text-[9px] uppercase tracking-wider text-[var(--color-text-muted)] border-b border-[var(--color-border)]">
                    <th className="px-0.5">{t("Port")}</th>
                    <th className="px-0.5">{t("Far end")}</th>
                    <th className="px-0.5">{t("Mode")}</th>
                    <th className="px-0.5">{t("Untagged")}</th>
                    <th className="px-0.5">{t("Tagged")}</th>
                    <th className="px-0.5">PoE</th>
                    <th className="px-0.5">{t("Uplink")}</th>
                    <th className="px-0.5">LAG</th>
                    <th className="px-0.5"></th>
                  </tr>
                </thead>
                <tbody>
                  {zeilen.map((z) => (
                    <tr key={z.portId} className={`border-b border-[var(--color-border)]/50 ${z.manuell ? "bg-amber-50" : ""}`} data-port={z.label}>
                      <td className="px-0.5 whitespace-nowrap">{z.label}</td>
                      <td className="px-0.5 truncate max-w-[110px]" title={z.beschreibung}>{z.gegenstelle || "—"}</td>
                      <td className="px-0.5">
                        <select className={input} value={z.modus} onChange={(e) => setPort(z.portId, { modus: e.target.value as SwitchPortConfig["modus"] })}>
                          <option value="access">Access</option>
                          <option value="trunk">Trunk</option>
                          <option value="aus">{t("Off")}</option>
                        </select>
                      </td>
                      <td className="px-0.5">
                        <select className={input} value={z.untagged ?? ""} onChange={(e) => setPort(z.portId, { untagged: e.target.value || undefined })}>
                          <option value="">—</option>
                          {netz.vlans.map((v) => <option key={v.key} value={v.key}>{vlanAnzeige(netz, v.key)}</option>)}
                        </select>
                      </td>
                      <td className="px-0.5">
                        {z.modus === "trunk" ? (
                          <TaggedAuswahl
                            wert={z.tagged}
                            vlans={netz.vlans.map((v) => ({ key: v.key, text: vlanAnzeige(netz, v.key) }))}
                            onChange={(tagged) => setPort(z.portId, { tagged })}
                          />
                        ) : "—"}
                      </td>
                      <td className="px-0.5">
                        <select className={input} value={z.poe ?? "auto"} onChange={(e) => setPort(z.portId, { poe: e.target.value as SwitchPortConfig["poe"] })}>
                          <option value="auto">auto</option>
                          <option value="an">{t("On")}</option>
                          <option value="aus">{t("Off")}</option>
                        </select>
                      </td>
                      <td className="px-0.5 text-center"><input type="checkbox" checked={!!z.uplink} onChange={(e) => setPort(z.portId, { uplink: e.target.checked || undefined })} /></td>
                      <td className="px-0.5">
                        <input className={`${input} w-10`} defaultValue={z.lag ?? ""} key={z.lag ?? ""}
                          onBlur={(e) => { if ((e.target.value.trim() || undefined) !== z.lag) setPort(z.portId, { lag: e.target.value.trim() || undefined }); }}
                          onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} />
                      </td>
                      <td className="px-0.5">
                        {z.manuell && (
                          <button className="text-amber-700 hover:underline cursor-pointer" title={t("Set by hand. Click to let the automatic take it back.")} onClick={() => resetSwitchPorts(nodeId, [z.portId])}>
                            ✎↺
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {manuelle > 0 && (
                <button className="text-[10px] text-blue-700 hover:underline cursor-pointer" onClick={() => resetSwitchPorts(nodeId)}>
                  {t("Restore automatic ({n} ports set by hand)", { n: manuelle })}
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function TaggedAuswahl({ wert, vlans, onChange }: {
  wert: string[] | "alle" | undefined;
  vlans: { key: string; text: string }[];
  onChange: (v: string[] | "alle") => void;
}) {
  const t = useT();
  const liste = wert === "alle" ? [] : wert ?? [];
  return (
    <details className="relative">
      <summary className="cursor-pointer list-none text-[10px] max-w-[140px] truncate">
        {wert === "alle" ? t("all") : liste.length ? liste.map((k) => vlans.find((v) => v.key === k)?.text ?? `${k}?`).join(", ") : "—"}
      </summary>
      <div className="absolute z-10 bg-white border border-[var(--color-border)] rounded shadow p-1 space-y-0.5 min-w-[160px]">
        <label className="flex items-center gap-1 cursor-pointer">
          <input type="checkbox" checked={wert === "alle"} onChange={(e) => onChange(e.target.checked ? "alle" : [])} />
          {t("all")}
        </label>
        {vlans.map((v) => (
          <label key={v.key} className="flex items-center gap-1 cursor-pointer">
            <input
              type="checkbox"
              disabled={wert === "alle"}
              checked={liste.includes(v.key)}
              onChange={(e) => onChange(e.target.checked ? [...liste, v.key] : liste.filter((k) => k !== v.key))}
            />
            {v.text}
          </label>
        ))}
      </div>
    </details>
  );
}
