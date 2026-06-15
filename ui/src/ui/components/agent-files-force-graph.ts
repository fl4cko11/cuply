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
  private handleWheel = (event: WheelEvent) => {
    event.preventDefault();
  };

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
      cursor: grab;
    }

    .graph:active {
      cursor: grabbing;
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
      border: 1px solid rgb(219 198 170 / 24%);
      border-radius: 999px;
      background: rgb(22 16 13 / 78%);
      color: rgb(245 238 226 / 92%);
      font: inherit;
      font-size: 18px;
      line-height: 1;
      cursor: pointer;
      box-shadow:
        inset 0 1px 0 rgb(246 238 220 / 8%),
        0 12px 24px rgb(0 0 0 / 22%);
    }

    .control-btn:hover {
      border-color: rgb(142 191 224 / 38%);
      background: rgb(27 20 16 / 88%);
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
    container.addEventListener("wheel", this.handleWheel, { passive: false });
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
    const container = this.renderRoot.querySelector(".graph");
    container?.removeEventListener("wheel", this.handleWheel);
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
    const edgeLength = nodeCount > 60 ? 108 : nodeCount > 36 ? 138 : 172;
    const repulsion = nodeCount > 60 ? 620 : nodeCount > 36 ? 900 : 1180;

    this.chart.setOption(
      {
        backgroundColor: "transparent",
        animation: false,
        tooltip: {
          show: true,
          trigger: "item",
          backgroundColor: "rgba(20, 14, 10, 0.94)",
          borderColor: "rgba(120, 191, 234, 0.18)",
          textStyle: { color: "#f5eee2", fontSize: 12 },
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
            color: "rgba(245, 238, 226, 0.72)",
            fontSize: 12,
          },
          data: this.categories.map((category) => category.name),
        },
        series: [
          {
            type: "graph",
            layout: "force",
            roam: "move",
            zoom: this.zoomLevel,
            scaleLimit: { min: 0.48, max: 1.5 },
            draggable: true,
            focusNodeAdjacency: false,
            categories: this.categories,
            data: this.nodes,
            links: this.links,
            label: {
              show: true,
              position: "right",
              distance: 10,
              color: "#f5eee2",
              fontSize: 12,
              fontWeight: 600,
            },
            labelLayout: {
              hideOverlap: true,
            },
            lineStyle: {
              color: "rgba(151, 191, 222, 0.28)",
              opacity: 0.42,
              width: 1.3,
              curveness: 0.08,
            },
            emphasis: {
              focus: "none",
              scale: 1.08,
              lineStyle: {
                opacity: 0.7,
                width: 1.8,
              },
            },
            force: {
              initLayout: "circular",
              layoutAnimation: false,
              repulsion,
              gravity: 0.05,
              edgeLength,
              friction: 0.12,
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

if (!customElements.get("agent-files-force-graph")) {
  customElements.define("agent-files-force-graph", AgentFilesForceGraph);
}

declare global {
  interface HTMLElementTagNameMap {
    "agent-files-force-graph": AgentFilesForceGraph;
  }
}
