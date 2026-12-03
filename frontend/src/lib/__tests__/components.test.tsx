import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MarkdownText } from "@/components/ui/MarkdownText";
import { FlowchartSvg, MindMapSvg } from "@/components/ui/DiagramSvg";
import { setAuthToken, getAuthToken } from "@/lib/api";

describe("AI Study Assistant UI Components & Helpers", () => {
  it("renders headings, bold text, code, and bullet lists safely via MarkdownText", () => {
    render(
      <MarkdownText
        content={"## Key Concept\n- **Deadlock** occurs when `Circular Wait` holds.\n- Uses `Banker's Algorithm`."}
      />
    );
    expect(screen.getByText("Key Concept")).toBeInTheDocument();
    expect(screen.getByText("Deadlock")).toBeInTheDocument();
    expect(screen.getByText("Circular Wait")).toBeInTheDocument();
  });

  it("renders pure SVG FlowchartSvg from Mermaid syntax", () => {
    render(
      <FlowchartSvg
        title="OS Process Lifecycle"
        caption="State transitions"
        mermaid={"flowchart LR\nA[New] --> B[Ready] --> C[Running]"}
      />
    );
    const svg = screen.getByRole("img", { name: "OS Process Lifecycle" });
    expect(svg).toBeInTheDocument();
    expect(screen.getByText("New")).toBeInTheDocument();
    expect(screen.getByText("Ready")).toBeInTheDocument();
    expect(screen.getByText("Running")).toBeInTheDocument();
  });

  it("renders radial SVG MindMapSvg with center and branches", () => {
    render(
      <MindMapSvg
        center="Thermodynamics"
        branches={[
          { branch: "First Law", leaves: ["Energy Conservation", "Delta U = Q - W"] },
          { branch: "Second Law", leaves: ["Entropy", "Heat Engines"] },
        ]}
      />
    );
    expect(screen.getByRole("img", { name: "Mind map for Thermodynamics" })).toBeInTheDocument();
    expect(screen.getByText("First Law")).toBeInTheDocument();
    expect(screen.getByText("Second Law")).toBeInTheDocument();
  });

  it("stores and clears auth token in localStorage", () => {
    setAuthToken("uuid-jwt-token-123");
    expect(getAuthToken()).toBe("uuid-jwt-token-123");
    setAuthToken(null);
    expect(getAuthToken()).toBeNull();
  });
});
