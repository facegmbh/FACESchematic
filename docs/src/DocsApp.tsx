import { useState, useEffect } from "react";
import Layout from "./components/Layout";
import { BASE, getPath, navigateTo, onNavigate, withBase } from "./navigate";
import { tr } from "./locale";
import OverviewPage from "./pages/Overview";
import GettingStartedPage from "./pages/GettingStarted";
import DevicesAndPortsPage from "./pages/DevicesAndPorts";
import ConnectionsPage from "./pages/Connections";
import EdgeRoutingPage from "./pages/EdgeRouting";
import RoomsAndGroupingPage from "./pages/RoomsAndGrouping";
import DeviceLibraryPage from "./pages/DeviceLibrary";
import ImportExportPage from "./pages/ImportExport";
import DeviceTemplateSchemaPage from "./pages/DeviceTemplateSchema";
import ImportDevicesPage from "./pages/ImportDevices";
import NotesPage from "./pages/Notes";
import PrintingPage from "./pages/Printing";
import PackListPage from "./pages/PackList";
import ApiPage from "./pages/Api";
import SelfHostingPage from "./pages/SelfHosting";
import AiAssistantPage from "./pages/AiAssistant";
import RacksPage from "./pages/Racks";
import PrintSheetsPage from "./pages/PrintSheets";
import FloorplansPage from "./pages/Floorplans";
import DistributionBoardsPage from "./pages/DistributionBoards";
import BoardLayoutPage from "./pages/BoardLayout";
import PatchPanelsPage from "./pages/PatchPanels";

const routes: Record<string, { title: string; component: React.FC }> = {
  "": { title: "Overview", component: OverviewPage },
  overview: { title: "Overview", component: OverviewPage },
  "getting-started": { title: "Getting Started", component: GettingStartedPage },
  "devices-and-ports": { title: "Devices & Ports", component: DevicesAndPortsPage },
  connections: { title: "Connections", component: ConnectionsPage },
  "connection-routing": { title: "Connection Routing", component: EdgeRoutingPage },
  "rooms-and-grouping": { title: "Rooms & Grouping", component: RoomsAndGroupingPage },
  racks: { title: "Rack Builder", component: RacksPage },
  "patch-panels": { title: "Patch Panels & Patch Bay", component: PatchPanelsPage },
  "print-sheets": { title: "Print Sheets", component: PrintSheetsPage },
  floorplans: { title: "Floorplans", component: FloorplansPage },
  "distribution-boards": { title: "Distribution Boards", component: DistributionBoardsPage },
  "board-layout": { title: "Board Layout", component: BoardLayoutPage },
  notes: { title: "Notes & Annotations", component: NotesPage },
  "device-library": { title: "Device Library", component: DeviceLibraryPage },
  "pack-list": { title: "Pack List & Reports", component: PackListPage },
  printing: { title: "Printing & Title Block", component: PrintingPage },
  "import-export": { title: "Files & Exports", component: ImportExportPage },
  "import-devices": { title: "Import Devices", component: ImportDevicesPage },
  "device-template-schema": { title: "Device Template Schema", component: DeviceTemplateSchemaPage },
  "self-hosting": { title: "Self-Hosting", component: SelfHostingPage },
  "ai-assistant": { title: "AI Assistant (MCP)", component: AiAssistantPage },
  api: { title: "Public API", component: ApiPage },
};

function initPath(): string {
  // Redirect legacy hash-based URLs to path equivalents
  const hash = window.location.hash.replace(/^#\/?/, "");
  if (hash && hash in routes) {
    window.history.replaceState({}, "", withBase(hash));
    return hash;
  }
  return getPath();
}

export default function DocsApp() {
  const [path, setPath] = useState(initPath);

  useEffect(() => {
    return onNavigate(() => setPath(getPath()));
  }, []);

  // The pages link to each other and to their example files with site-absolute paths
  // ("/racks", "/examples/x.csv"). Served under a sub-path those would leave the docs, so
  // every such click is taken here: a page is opened in place, a file from under BASE.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a");
      const href = a?.getAttribute("href");
      if (!a || !href || !href.startsWith("/") || href.startsWith("//") || a.target === "_blank") return;
      if (BASE !== "/" && href.startsWith(BASE)) return;
      const [slug, anchor] = href.slice(1).split("#");
      if (slug in routes) {
        e.preventDefault();
        navigateTo(slug);
        if (anchor) requestAnimationFrame(() => document.getElementById(anchor)?.scrollIntoView());
      } else if (BASE !== "/") {
        a.setAttribute("href", withBase(href));
      }
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  const route = routes[path] ?? routes[""];
  const Page = route.component;

  useEffect(() => {
    document.title = `${tr(route.title)} — ${tr("EasySchematic")} ${tr("Docs")}`;
    document.querySelector("main")?.scrollTo(0, 0);

    // Update JSON-LD structured data per page
    const slug = path || "overview";
    const jsonLd = {
      "@context": "https://schema.org",
      "@type": "TechArticle",
      "headline": `${route.title} — EasySchematic Docs`,
      "url": `https://docs.easyschematic.live/${slug}`,
      "isPartOf": { "@type": "WebSite", "name": "EasySchematic Docs", "url": "https://docs.easyschematic.live" },
    };
    let script = document.querySelector<HTMLScriptElement>('script[data-jsonld]');
    if (!script) {
      script = document.createElement("script");
      script.type = "application/ld+json";
      script.setAttribute("data-jsonld", "");
      document.head.appendChild(script);
    }
    script.textContent = JSON.stringify(jsonLd);
  }, [path, route.title]);

  return (
    <Layout>
      <Page />
    </Layout>
  );
}
