import { LitElement, css, html } from "lit";
import { property } from "lit/decorators.js";
import * as echarts from "echarts/core";
import { GraphChart } from "echarts/charts";
import { LegendComponent, TooltipComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";

echarts.use([GraphChart, LegendComponent, TooltipComponent, CanvasRenderer]);

export type AgentFilesForceGraphCategory = {
  name: string;
};

export type AgentFilesForceGraphNode = {
  id: string;
  name: string;
  category: number;
  symbolSize: number;
  symbol?: string;
  value?: string;
  fileName?: string;
  parentId?: string;
  kind: "root" | "file" | "fact" | "add";
  itemStyle?: { color?: string; borderColor?: string; borderWidth?: number };
  label?: { color?: string };
  x?: number;
  y?: number;
};

export type AgentFilesForceGraphLink = {
  source: string;
  target: string;
};

export class AgentFilesForceGraph extends LitElement {
  @property({ attribute: false }) nodes: AgentFilesForceGraphNode[] = [];
  @property({ attribute: false }) links: AgentFilesForceGraphLink[] = [];
  @property({ attribute: false }) categories: AgentFilesForceGraphCategory[] = [];
  @property({ attribute: false }) onNodeActivate?: (node: AgentFilesForceGraphNode) => void;

  private chart: echarts.ECharts | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private lastGraphKey = "";
  private zoomLevel = 0.94;

  static styles = css`
    :host {
      position: relative;
      display: block;
      width: 100%;
      height: 100%;
      min-height: 720px;
    }

    .graph {
      width: 100%;
      height: 100%;
      min-height: 720px;
      cursor: default;
    }

    .controls {
      position: absolute;
      top: 18px;
      right: 18px;
      z-index: 2;
      display: grid;
      gap: 8px;
    }

    .control-btn {
      width: 40px;
      height: 40px;
      border: 1px solid rgb(52 52 52 / 12%);
      border-radius: 999px;
      background: rgb(255 255 255 / 88%);
      color: rgb(52 52 52 / 92%);
      font: inherit;
      font-size: 18px;
      line-height: 1;
      cursor: pointer;
      box-shadow:
        inset 0 1px 0 rgb(255 255 255 / 85%),
        0 10px 20px rgb(0 0 0 / 10%);
    }

    .control-btn:hover {
      border-color: rgb(14 107 168 / 28%);
      background: rgb(255 255 255 / 96%);
    }
  `;

  override render() {
    return html`
      <div class="controls">
        <button class="control-btn" type="button" @click=${() => this.adjustZoom(-0.12)}>−</button>
        <button class="control-btn" type="button" @click=${() => this.adjustZoom(0.12)}>+</button>
      </div>
      <div class="graph"></div>
    `;
  }

  override firstUpdated() {
    const container = this.renderRoot.querySelector(".graph");
    if (!(container instanceof HTMLDivElement)) {
      return;
    }

    this.chart = echarts.init(container, undefined, { renderer: "canvas" });
    this.chart.on("click", (params) => {
      if (params.dataType !== "node" || !params.data) {
        return;
      }
      this.onNodeActivate?.(params.data as AgentFilesForceGraphNode);
    });

    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver(() => {
        this.chart?.resize();
      });
      this.resizeObserver.observe(container);
    }

    this.renderChart();
  }

  override updated(changed: Map<PropertyKey, unknown>) {
    if (
      changed.has("nodes") ||
      changed.has("links") ||
      changed.has("categories")
    ) {
      this.renderChart();
    }
  }

  override disconnectedCallback() {
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.chart?.dispose();
    this.chart = null;
    super.disconnectedCallback();
  }

  private renderChart() {
    if (!this.chart) {
      return;
    }

    const graphKey = JSON.stringify({
      nodes: this.nodes.map((node) => ({
        id: node.id,
        name: node.name,
        category: node.category,
        parentId: node.parentId ?? null,
        kind: node.kind,
      })),
      links: this.links,
    });
    if (graphKey === this.lastGraphKey) {
      return;
    }
    this.lastGraphKey = graphKey;

    const nodeCount = this.nodes.length;
    const zoom = nodeCount > 60 ? 0.72 : nodeCount > 36 ? 0.82 : 0.94;
    this.zoomLevel = Math.min(1.5, Math.max(0.48, zoom));
    const positionedNodes = layoutGraphNodes(this.nodes, this.links);

    this.chart.setOption(
      {
        backgroundColor: "transparent",
        animation: true,
        animationDurationUpdate: 900,
        animationEasingUpdate: "quarticInOut",
        tooltip: {
          show: true,
          trigger: "item",
          backgroundColor: "rgba(255, 255, 255, 0.96)",
          borderColor: "rgba(14, 107, 168, 0.18)",
          textStyle: { color: "#343434", fontSize: 12 },
          formatter: (params: { dataType?: string; data?: AgentFilesForceGraphNode }) => {
            if (params.dataType !== "node" || !params.data) {
              return "";
            }
            return params.data.value ? `${params.data.name}<br/>${params.data.value}` : params.data.name;
          },
        },
        legend: {
          show: true,
          top: 18,
          left: 18,
          orient: "vertical",
          itemWidth: 12,
          itemHeight: 12,
          textStyle: {
            color: "rgba(52, 52, 52, 0.72)",
            fontSize: 12,
          },
          data: this.categories.map((category) => category.name),
        },
        series: [
          {
            type: "graph",
            layout: "force",
            roam: false,
            zoom: this.zoomLevel,
            scaleLimit: { min: 0.48, max: 1.5 },
            draggable: true,
            force: {
              repulsion: nodeCount > 36 ? 300 : 380,
              edgeLength: [92, 164],
              gravity: 0.045,
              friction: 0.82,
              layoutAnimation: true,
            },
            focusNodeAdjacency: false,
            categories: this.categories,
            data: positionedNodes,
            links: this.links,
            label: {
              show: true,
              position: "right",
              distance: 10,
              color: "#343434",
              fontSize: 12,
              fontWeight: 600,
            },
            labelLayout: {
              hideOverlap: true,
            },
            lineStyle: {
              color: "rgba(80, 124, 166, 0.62)",
              opacity: 0.9,
              width: 2.1,
              curveness: 0.06,
            },
            emphasis: {
              focus: "none",
              scale: 1.08,
              lineStyle: {
                opacity: 1,
                width: 2.8,
                color: "rgba(14, 107, 168, 0.95)",
              },
            },
          },
        ],
      },
      true,
    );
  }

  private adjustZoom(delta: number) {
    if (!this.chart) {
      return;
    }
    this.zoomLevel = Math.min(1.5, Math.max(0.48, this.zoomLevel + delta));
    this.chart.setOption({
      series: [
        {
          type: "graph",
          zoom: this.zoomLevel,
        },
      ],
    });
  }
}

function layoutGraphNodes(
  nodes: AgentFilesForceGraphNode[],
  links: AgentFilesForceGraphLink[],
): AgentFilesForceGraphNode[] {
  const rootNode = nodes.find((node) => node.kind === "root") ?? nodes[0];
  if (!rootNode) {
    return nodes;
  }

  const positioned = new Map<string, AgentFilesForceGraphNode>();
  const outgoing = new Map<string, AgentFilesForceGraphNode[]>();
  const nodeById = new Map(nodes.map((node) => [node.id, node] as const));

  for (const link of links) {
    const sourceNode = nodeById.get(link.source);
    const targetNode = nodeById.get(link.target);
    if (!sourceNode || !targetNode) {
      continue;
    }
    const list = outgoing.get(sourceNode.id) ?? [];
    list.push(targetNode);
    outgoing.set(sourceNode.id, list);
  }

  const placeNode = (
    node: AgentFilesForceGraphNode,
    x: number,
    y: number,
    depth: number,
    angle: number,
  ) => {
    positioned.set(node.id, { ...node, x, y });
    const children = outgoing.get(node.id) ?? [];
    if (children.length === 0) {
      return;
    }
    const radius = depth === 0 ? 250 : Math.max(110, 165 - depth * 18);
    const spread = depth === 0 ? Math.PI * 2 : Math.min(Math.PI * 0.9, 1.8 + children.length * 0.14);
    const startAngle = depth === 0 ? -Math.PI / 2 : angle - spread / 2;
    const step = depth === 0
      ? spread / Math.max(children.length, 1)
      : children.length === 1
        ? 0
        : spread / (children.length - 1);

    children.forEach((child, index) => {
      const childAngle = depth === 0 ? startAngle + step * index : startAngle + step * index;
      placeNode(
        child,
        x + Math.cos(childAngle) * radius,
        y + Math.sin(childAngle) * radius,
        depth + 1,
        childAngle,
      );
    });
  };

  placeNode(rootNode, 0, 0, 0, -Math.PI / 2);

  return nodes.map((node) => positioned.get(node.id) ?? node);
}

if (!customElements.get("agent-files-force-graph")) {
  customElements.define("agent-files-force-graph", AgentFilesForceGraph);
}

declare global {
  interface HTMLElementTagNameMap {
    "agent-files-force-graph": AgentFilesForceGraph;
  }
}
