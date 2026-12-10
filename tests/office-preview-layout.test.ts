import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import {
  computeFitScale,
  emuToPx,
  extractPicSpecsFromXml,
  inspectPptxPackage,
  mapOfficeFontFamily,
  parsePresentationSlideSize,
} from "@/components/preview/pptxLayout";

describe("PPTX slide sizing, layout geometry, and font mapping", () => {
  it("converts <p:sldSz> EMU dimensions to 96-DPI pixels (9525 EMU = 1 px)", () => {
    expect(emuToPx(12_192_000)).toBe(1280);
    expect(emuToPx(6_858_000)).toBe(720);

    const widescreen = parsePresentationSlideSize(
      `<p:presentation><p:sldSz cx="12192000" cy="6858000"/></p:presentation>`
    );
    expect(widescreen.widthPx).toBe(1280);
    expect(widescreen.heightPx).toBe(720);

    const classic4x3 = parsePresentationSlideSize(
      `<p:presentation><p:sldSz cx="9144000" cy="6858000"/></p:presentation>`
    );
    expect(classic4x3.widthPx).toBe(960);
    expect(classic4x3.heightPx).toBe(720);
  });

  it("extracts exact <a:off>, <a:ext>, rotation, and <a:srcRect> crop for master/layout logos", () => {
    const rels = new Map<string, string>([
      ["rId2", "ppt/media/image1.png"],
    ]);
    const layoutXml = `
      <p:sldLayout>
        <p:cSld>
          <p:spTree>
            <p:pic>
              <p:nvPicPr>
                <p:cNvPr id="4" name="SSE Logo"/>
                <p:cNvPicPr/>
                <p:nvPr userDrawn="1"/>
              </p:nvPicPr>
              <p:blipFill>
                <a:blip r:embed="rId2"/>
                <a:srcRect l="10000" t="0" r="10000" b="20000"/>
              </p:blipFill>
              <p:spPr>
                <a:xfrm rot="5400000" flipH="1">
                  <a:off x="1016000" y="381000"/>
                  <a:ext cx="1270000" cy="635000"/>
                </a:xfrm>
              </p:spPr>
            </p:pic>
          </p:spTree>
        </p:cSld>
      </p:sldLayout>
    `;

    const pics = extractPicSpecsFromXml(layoutXml, rels, "layout");
    expect(pics).toHaveLength(1);
    expect(pics[0]).toMatchObject({
      layer: "layout",
      mediaTarget: "ppt/media/image1.png",
      xPt: 80,
      yPt: 30,
      wPt: 100,
      hPt: 50,
      rotateDeg: 90,
      flipH: true,
      flipV: false,
      srcRect: { l: 0.1, t: 0, r: 0.1, b: 0.2 },
    });
  });

  it("inspects a multi-slide PPTX package and resolves real slide count, dimensions, and master/layout logo specs", async () => {
    const zip = new JSZip();
    zip.file(
      "ppt/presentation.xml",
      `<p:presentation><p:sldSz cx="12192000" cy="6858000"/></p:presentation>`
    );
    zip.file("ppt/media/image1.png", Uint8Array.from([0x89, 0x50, 0x4e, 0x47]));
    zip.file(
      "ppt/slideMasters/slideMaster1.xml",
      `<p:sldMaster><p:cSld><p:spTree></p:spTree></p:cSld></p:sldMaster>`
    );
    zip.file(
      "ppt/slideMasters/_rels/slideMaster1.xml.rels",
      `<Relationships></Relationships>`
    );
    zip.file(
      "ppt/slideLayouts/slideLayout1.xml",
      `<p:sldLayout><p:cSld><p:spTree>
        <p:pic>
          <p:blipFill><a:blip r:embed="rId2"/></p:blipFill>
          <p:spPr><a:xfrm><a:off x="952500" y="476250"/><a:ext cx="1143000" cy="571500"/></a:xfrm></p:spPr>
        </p:pic>
      </p:spTree></p:cSld></p:sldLayout>`
    );
    zip.file(
      "ppt/slideLayouts/_rels/slideLayout1.xml.rels",
      `<Relationships>
        <Relationship Id="rId1" Target="../slideMasters/slideMaster1.xml"/>
        <Relationship Id="rId2" Target="../media/image1.png"/>
      </Relationships>`
    );

    for (let i = 1; i <= 17; i++) {
      zip.file(
        `ppt/slides/slide${i}.xml`,
        `<p:sld><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Slide ${i}</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>`
      );
      zip.file(
        `ppt/slides/_rels/slide${i}.xml.rels`,
        `<Relationships><Relationship Id="rId1" Target="../slideLayouts/slideLayout1.xml"/></Relationships>`
      );
    }

    const buf = await zip.generateAsync({ type: "arraybuffer" });
    const info = await inspectPptxPackage(buf);

    expect(info.slideCount).toBe(17);
    expect(info.dimensions.widthPx).toBe(1280);
    expect(info.dimensions.heightPx).toBe(720);
    expect(info.slideSpecs[0].layoutPics).toHaveLength(1);
    expect(info.slideSpecs[0].layoutPics[0].mediaTarget).toBe(
      "ppt/media/image1.png"
    );
  });

  it("maps Office fonts to metric-compatible local fallbacks without external CDNs", () => {
    expect(mapOfficeFontFamily("Calibri")).toContain("Carlito");
    expect(mapOfficeFontFamily("Arial")).toContain("Liberation Sans");
    expect(mapOfficeFontFamily("Times New Roman")).toContain("Liberation Serif");
    expect(mapOfficeFontFamily("Consolas")).toContain("Liberation Mono");
  });

  it("computes uniform fit scale preserving slide aspect ratio", () => {
    const scale = computeFitScale(960, 1280);
    expect(scale).toBe(0.75);
    expect(Math.round(720 * scale)).toBe(540);
  });
});
