import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import {
  computeFitScale,
  emuToPx,
  extractPicSpecsFromXml,
  inspectPptxPackage,
  mapOfficeFontFamily,
  parsePresentationSlideSize,
  preparePptxPackageForPreview,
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

  it("normalizes media filenames, AlternateContent, master/layout shapes, group offsets, theme fonts, slide order, and backgrounds", async () => {
    const zip = new JSZip();
    zip.file(
      "ppt/presentation.xml",
      `<p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
        <p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>
        <p:sldIdLst>
          <p:sldId id="257" r:id="rId3"/>
          <p:sldId id="256" r:id="rId2"/>
        </p:sldIdLst>
        <p:sldSz cx="12192000" cy="6858000"/>
      </p:presentation>`
    );
    zip.file(
      "ppt/_rels/presentation.xml.rels",
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
        <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>
        <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/>
        <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide2.xml"/>
      </Relationships>`
    );
    zip.file(
      "ppt/theme/theme1.xml",
      `<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
        <a:themeElements>
          <a:clrScheme name="Custom">
            <a:dk1><a:srgbClr val="112233"/></a:dk1>
            <a:lt1><a:srgbClr val="FFFFFF"/></a:lt1>
            <a:accent1><a:srgbClr val="2B2644"/></a:accent1>
          </a:clrScheme>
          <a:fontScheme name="Custom">
            <a:majorFont><a:latin typeface="Montserrat"/></a:majorFont>
            <a:minorFont><a:latin typeface="Inter"/></a:minorFont>
          </a:fontScheme>
        </a:themeElements>
      </a:theme>`
    );
    zip.file("ppt/media/media1.png", Uint8Array.from([0x89, 0x50, 0x4e, 0x47]));
    zip.file(
      "ppt/slideMasters/slideMaster1.xml",
      `<p:sldMaster><p:clrMap bg1="lt1" tx1="dk1" accent1="accent1"/><p:cSld><p:spTree></p:spTree></p:cSld></p:sldMaster>`
    );
    zip.file(
      "ppt/slideMasters/_rels/slideMaster1.xml.rels",
      `<Relationships><Relationship Id="rId1" Target="../theme/theme1.xml"/></Relationships>`
    );
    zip.file(
      "ppt/slideLayouts/customLayout.xml",
      `<p:sldLayout><p:cSld><p:spTree>
        <p:sp>
          <p:nvSpPr><p:cNvPr id="2" name="HeaderBar"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>
          <p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="12192000" cy="762000"/></a:xfrm><a:solidFill><a:schemeClr val="accent1"/></a:solidFill></p:spPr>
        </p:sp>
        <p:sp>
          <p:nvSpPr><p:cNvPr id="3" name="TitlePh"/><p:cNvSpPr/><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr>
          <p:spPr/>
        </p:sp>
      </p:spTree></p:cSld></p:sldLayout>`
    );
    zip.file(
      "ppt/slideLayouts/_rels/customLayout.xml.rels",
      `<Relationships><Relationship Id="rId1" Target="../slideMasters/slideMaster1.xml"/></Relationships>`
    );

    // slide1: gradient background + AlternateContent fallback pic + grouped shape at x="0"
    zip.file(
      "ppt/slides/slide1.xml",
      `<p:sld><p:cSld>
        <p:bg><p:bgPr><a:gradFill><a:gsLst><a:gs pos="0"><a:srgbClr val="112233"/></a:gs><a:gs pos="100000"><a:srgbClr val="445566"/></a:gs></a:gsLst><a:lin ang="5400000"/></a:gradFill></p:bgPr></p:bg>
        <p:spTree>
          <mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006">
            <mc:Choice Requires="a14"><p:sp><p:nvSpPr><p:cNvPr id="9" name="SVG"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr></p:sp></mc:Choice>
            <mc:Fallback>
              <p:pic>
                <p:nvPicPr><p:cNvPr id="10" name="FallbackPic"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr>
                <p:blipFill><a:blip r:embed="rId2"/></p:blipFill>
                <p:spPr><a:xfrm><a:off x="127000" y="127000"/><a:ext cx="1270000" cy="635000"/></a:xfrm></p:spPr>
              </p:pic>
            </mc:Fallback>
          </mc:AlternateContent>
          <p:grpSp>
            <p:nvGrpSpPr><p:cNvPr id="20" name="Group"/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
            <p:grpSpPr><a:xfrm><a:off x="100000" y="100000"/><a:ext cx="500000" cy="500000"/><a:chOff x="0" y="0"/><a:chExt cx="500000" cy="500000"/></a:xfrm></p:grpSpPr>
            <p:sp>
              <p:nvSpPr><p:cNvPr id="21" name="Child"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>
              <p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="250000" cy="250000"/></a:xfrm><a:solidFill><a:srgbClr val="FF0000"/></a:solidFill></p:spPr>
              <p:txBody><a:p><a:r><a:rPr sz="2400"><a:latin typeface="+mj-lt"/></a:rPr><a:t>Hello</a:t></a:r></a:p></p:txBody>
            </p:sp>
          </p:grpSp>
        </p:spTree>
      </p:cSld></p:sld>`
    );
    zip.file(
      "ppt/slides/_rels/slide1.xml.rels",
      `<Relationships>
        <Relationship Id="rId1" Target="../slideLayouts/customLayout.xml"/>
        <Relationship Id="rId2" Target="../media/media1.png"/>
      </Relationships>`
    );

    // slide2: ordered FIRST by <p:sldIdLst>
    zip.file(
      "ppt/slides/slide2.xml",
      `<p:sld><p:cSld><p:bg><p:bgPr><a:solidFill><a:schemeClr val="accent1"/></a:solidFill></p:bgPr></p:bg><p:spTree></p:spTree></p:cSld></p:sld>`
    );
    zip.file(
      "ppt/slides/_rels/slide2.xml.rels",
      `<Relationships><Relationship Id="rId1" Target="../slideLayouts/customLayout.xml"/></Relationships>`
    );

    const rawBuf = await zip.generateAsync({ type: "arraybuffer" });
    const { normalizedBuffer, pkgInfo } = await preparePptxPackageForPreview(rawBuf);

    // 1. Respects <p:sldIdLst> order (slide2 first, slide1 second)
    expect(pkgInfo.slideCount).toBe(2);
    expect(pkgInfo.slideSpecs[0].slidePath).toBe("ppt/slides/slide2.xml");
    expect(pkgInfo.slideSpecs[1].slidePath).toBe("ppt/slides/slide1.xml");

    // 2. Resolves solid and gradient backgrounds cleanly
    expect(pkgInfo.slideSpecs[0].background).toEqual({
      type: "solid",
      color: "rgba(43, 38, 68, 1)",
    });
    expect(pkgInfo.slideSpecs[1].background).toEqual({
      type: "gradient",
      css: "linear-gradient(180deg, rgba(17, 34, 51, 1) 0%, rgba(68, 85, 102, 1) 100%)",
    });

    // 3. Unwrapped AlternateContent fallback pic and excluded grouped images from top-level slidePics
    expect(pkgInfo.slideSpecs[1].slidePics).toHaveLength(1);
    expect(pkgInfo.slideSpecs[1].slidePics[0].mediaTarget).toMatch(
      /^ppt\/media\/image_tv_\d+\.png$/
    );

    // 4. Inspect normalized XML inside zip
    const outZip = await JSZip.loadAsync(normalizedBuffer);
    const outPres = await outZip.files["ppt/presentation.xml"].async("text");
    expect(outPres).toContain("<p:defaultTextStyle");

    const outLayout = await outZip.files["ppt/slideLayouts/customLayout.xml"].async("text");
    // Decorative shape gets userDrawn="1" and rect geometry; placeholder does not get userDrawn="1"
    expect(outLayout).toContain('userDrawn="1"');
    expect(outLayout).toContain('<a:prstGeom prst="rect">');

    const outSlide1 = await outZip.files["ppt/slides/slide1.xml"].async("text");
    expect(outSlide1).not.toContain("<mc:AlternateContent");
    // Group chOff and child off shifted by +1_000_000 EMU so u(x) > 20000
    expect(outSlide1).toContain('x="1000000"');
    // Theme font +mj-lt resolved and propagated to <a:ea>
    expect(outSlide1).toContain('<a:ea typeface="Montserrat"/>');
  });

  it("runs pptx-preview on a normalized PPTX with self-closing nvPr/rPr, orphaned ph, fillRef idx=0, and 1-stop gradFill without throwing", async () => {
    const zip = new JSZip();
    zip.file(
      "[Content_Types].xml",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
        <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
        <Default Extension="xml" ContentType="application/xml"/>
        <Default Extension="png" ContentType="image/png"/>
        <Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>
        <Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>
        <Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>
        <Override PartName="/ppt/slides/slide1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>
      </Types>`
    );
    zip.file(
      "ppt/presentation.xml",
      `<p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
        <p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>
        <p:sldIdLst><p:sldId id="256" r:id="rId2"/></p:sldIdLst>
        <p:sldSz cx="12192000" cy="6858000"/>
      </p:presentation>`
    );
    zip.file(
      "ppt/_rels/presentation.xml.rels",
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
        <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>
        <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/>
      </Relationships>`
    );
    zip.file(
      "ppt/theme/theme1.xml",
      `<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
        <a:themeElements>
          <a:clrScheme name="Office">
            <a:dk1><a:srgbClr val="000000"/></a:dk1>
            <a:lt1><a:srgbClr val="FFFFFF"/></a:lt1>
            <a:accent1><a:srgbClr val="4472C4"/></a:accent1>
          </a:clrScheme>
          <a:fontScheme name="Office">
            <a:majorFont><a:latin typeface="Calibri Light"/></a:majorFont>
            <a:minorFont><a:latin typeface="Calibri"/></a:minorFont>
          </a:fontScheme>
        </a:themeElements>
      </a:theme>`
    );
    zip.file(
      "ppt/slideMasters/slideMaster1.xml",
      `<p:sldMaster><p:clrMap bg1="lt1" tx1="dk1" accent1="accent1"/><p:cSld><p:spTree>
        <p:sp>
          <p:nvSpPr><p:cNvPr id="2" name="MasterBar"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>
          <p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="12192000" cy="500000"/></a:xfrm><a:solidFill><a:schemeClr val="accent1"/></a:solidFill></p:spPr>
        </p:sp>
        <p:sp>
          <p:nvSpPr><p:cNvPr id="3" name="DatePh"/><p:cNvSpPr/><p:nvPr><p:ph type="dt"/></p:nvPr></p:nvSpPr>
          <p:spPr><a:xfrm><a:off x="457200" y="6000000"/><a:ext cx="2000000" cy="400000"/></a:xfrm></p:spPr>
        </p:sp>
      </p:spTree></p:cSld></p:sldMaster>`
    );
    zip.file(
      "ppt/slideMasters/_rels/slideMaster1.xml.rels",
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/></Relationships>`
    );
    zip.file(
      "ppt/slideLayouts/slideLayout1.xml",
      `<p:sldLayout><p:cSld><p:spTree></p:spTree></p:cSld></p:sldLayout>`
    );
    zip.file(
      "ppt/slideLayouts/_rels/slideLayout1.xml.rels",
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>`
    );
    zip.file(
      "ppt/slides/slide1.xml",
      `<p:sld><p:cSld><p:spTree>
        <p:sp>
          <p:nvSpPr><p:cNvPr id="4" name="TransparentBox" txBox="1"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>
          <p:spPr><a:xfrm><a:off x="914400" y="914400"/><a:ext cx="5000000" cy="1000000"/></a:xfrm></p:spPr>
          <p:style><a:fillRef idx="0"><a:schemeClr val="accent1"/></a:fillRef></p:style>
          <p:txBody><a:bodyPr/><a:p><a:r><a:rPr sz="2400"/><a:t>First</a:t></a:r><a:r><a:rPr sz="2400"><a:latin typeface="+mj-lt"/></a:rPr><a:t>Second</a:t></a:r></a:p></p:txBody>
        </p:sp>
        <p:sp>
          <p:nvSpPr><p:cNvPr id="5" name="OrphanDate"/><p:cNvSpPr/><p:nvPr><p:ph type="dt"/></p:nvPr></p:nvSpPr>
          <p:spPr/>
          <p:txBody><a:bodyPr/><a:p><a:fld type="datetime1"><a:rPr sz="1200"/><a:t>2026</a:t></a:fld></a:p></p:txBody>
        </p:sp>
        <p:sp>
          <p:nvSpPr><p:cNvPr id="6" name="OneStopGrad"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>
          <p:spPr><a:xfrm><a:off x="914400" y="2500000"/><a:ext cx="3000000" cy="1000000"/></a:xfrm><a:gradFill><a:gsLst><a:gs pos="0"><a:srgbClr val="FF0000"/></a:gs></a:gsLst></a:gradFill></p:spPr>
        </p:sp>
      </p:spTree></p:cSld></p:sld>`
    );
    zip.file(
      "ppt/slides/_rels/slide1.xml.rels",
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/></Relationships>`
    );

    const rawBuf = await zip.generateAsync({ type: "arraybuffer" });
    const { normalizedBuffer } = await preparePptxPackageForPreview(rawBuf);

    interface MockEl {
      tagName: string;
      children: MockEl[];
      style: Record<string, string>;
      classList: {
        add: (c: string) => void;
        contains: (c: string) => boolean;
      };
      className: string;
      setAttribute: () => void;
      append: (...nodes: MockEl[]) => void;
      appendChild: (node: MockEl) => MockEl;
      prepend: (node: MockEl) => void;
      readonly firstElementChild: MockEl;
      innerHTML: string;
      innerText: string;
      textContent: string;
    }

    const makeEl = (tag: string): MockEl => {
      const children: MockEl[] = [];
      const classes = new Set<string>();
      const styleMap: Record<string, string> = {};
      const el: MockEl = {
        tagName: tag.toUpperCase(),
        children,
        style: new Proxy(styleMap, {
          set(target, prop, value) {
            target[String(prop)] = String(value);
            return true;
          },
          get(target, prop) {
            if (prop === "setProperty") {
              return (k: string, v: string) => {
                target[k] = String(v);
              };
            }
            return target[String(prop)] ?? "";
          },
        }),
        classList: {
          add: (c: string) => {
            classes.add(c);
          },
          contains: (c: string) => classes.has(c),
        },
        set className(v: string) {
          classes.clear();
          for (const c of v.split(/\s+/).filter(Boolean)) classes.add(c);
        },
        get className() {
          return Array.from(classes).join(" ");
        },
        setAttribute: () => {},
        append: (...nodes: MockEl[]) => {
          children.push(...nodes);
        },
        appendChild: (node: MockEl) => {
          children.push(node);
          return node;
        },
        prepend: (node: MockEl) => {
          children.unshift(node);
        },
        get firstElementChild(): MockEl {
          return children[0] ?? el;
        },
        innerHTML: "",
        innerText: "",
        textContent: "",
      };
      return el;
    };

    const prevDoc = (globalThis as { document?: unknown }).document;
    (globalThis as { document: unknown }).document = {
      createElement: (t: string) => makeEl(t),
      createElementNS: (_ns: string, t: string) => makeEl(t),
    };

    try {
      const root = makeEl("div");
      const { init } = await import("pptx-preview");
      const previewer = init(root as unknown as HTMLElement, {
        width: 1280,
        height: 720,
        mode: "list",
      });
      await previewer.preview(normalizedBuffer);
      expect(root.children).toHaveLength(1);
      const previewWrapper = root.children[0] as ReturnType<typeof makeEl>;
      expect(
        previewWrapper.classList.contains("pptx-preview-wrapper")
      ).toBe(true);
      expect(previewWrapper.children).toHaveLength(1);
      const slideWrapper = previewWrapper.children[0] as ReturnType<typeof makeEl>;
      expect(slideWrapper.classList.contains("pptx-preview-slide-wrapper")).toBe(
        true
      );
      expect(slideWrapper.style.height).toBe("720px");

      // Verify MasterBar was rendered inside .slide-master-wrapper
      const masterWrapper = (slideWrapper.children as Array<ReturnType<typeof makeEl>>).find(
        (c) => c.classList.contains("slide-master-wrapper")
      );
      expect(masterWrapper).toBeDefined();
      expect(masterWrapper!.children.length).toBeGreaterThan(0);
    } finally {
      if (prevDoc === undefined) {
        delete (globalThis as { document?: unknown }).document;
      } else {
        (globalThis as { document: unknown }).document = prevDoc;
      }
    }
  });
});
