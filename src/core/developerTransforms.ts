import * as yaml from 'js-yaml';
import { marked } from 'marked';
import * as TOML from 'smol-toml';
import type { TransformId } from './developerCatalog';

// ============================================================================
// NAMING & STRING HELPERS
// ============================================================================

function toPascal(name: string): string {
  const clean = name.replace(/[^a-zA-Z0-9]+/g, ' ').trim();
  if (!clean) return 'Root';
  return clean
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join('');
}

function toCamel(name: string): string {
  const p = toPascal(name);
  return p.charAt(0).toLowerCase() + p.slice(1);
}

function toSnake(name: string): string {
  return name
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase() || 'field';
}

function singularize(name: string): string {
  if (name.endsWith('ies') && name.length > 3) return `${name.slice(0, -3)}y`;
  if (name.endsWith('s') && name.length > 2 && !name.endsWith('ss')) return name.slice(0, -1);
  return name;
}

// ============================================================================
// SVG & HTML PARSING (BROWSER DOMPARSER)
// ============================================================================

const HTML_ATTR_MAP: Record<string, string> = {
  class: 'className',
  for: 'htmlFor',
  tabindex: 'tabIndex',
  readonly: 'readOnly',
  maxlength: 'maxLength',
  minlength: 'minLength',
  colspan: 'colSpan',
  rowspan: 'rowSpan',
  autocomplete: 'autoComplete',
  autofocus: 'autoFocus',
  contenteditable: 'contentEditable',
  crossorigin: 'crossOrigin',
  datetime: 'dateTime',
  enctype: 'encType',
  formaction: 'formAction',
  novalidate: 'noValidate',
  spellcheck: 'spellCheck',
  srcdoc: 'srcDoc',
  srcset: 'srcSet',
  usemap: 'useMap',
  value: 'defaultValue',
  checked: 'defaultChecked',
};

const SVG_ATTR_MAP: Record<string, string> = {
  'accent-height': 'accentHeight',
  'alignment-baseline': 'alignmentBaseline',
  'arabic-form': 'arabicForm',
  'baseline-shift': 'baselineShift',
  'cap-height': 'capHeight',
  'clip-path': 'clipPath',
  'clip-rule': 'clipRule',
  'color-interpolation': 'colorInterpolation',
  'color-interpolation-filters': 'colorInterpolationFilters',
  'color-profile': 'colorProfile',
  'dominant-baseline': 'dominantBaseline',
  'fill-opacity': 'fillOpacity',
  'fill-rule': 'fillRule',
  'flood-color': 'floodColor',
  'flood-opacity': 'floodOpacity',
  'font-family': 'fontFamily',
  'font-size': 'fontSize',
  'font-size-adjust': 'fontSizeAdjust',
  'font-stretch': 'fontStretch',
  'font-style': 'fontStyle',
  'font-variant': 'fontVariant',
  'font-weight': 'fontWeight',
  'horiz-adv-x': 'horizAdvX',
  'image-rendering': 'imageRendering',
  'letter-spacing': 'letterSpacing',
  'lighting-color': 'lightingColor',
  'marker-end': 'markerEnd',
  'marker-mid': 'markerMid',
  'marker-start': 'markerStart',
  'overline-position': 'overlinePosition',
  'paint-order': 'paintOrder',
  'pointer-events': 'pointerEvents',
  'shape-rendering': 'shapeRendering',
  'stop-color': 'stopColor',
  'stop-opacity': 'stopOpacity',
  'strikethrough-position': 'strikethroughPosition',
  'stroke-dasharray': 'strokeDasharray',
  'stroke-dashoffset': 'strokeDashoffset',
  'stroke-linecap': 'strokeLinecap',
  'stroke-linejoin': 'strokeLinejoin',
  'stroke-miterlimit': 'strokeMiterlimit',
  'stroke-opacity': 'strokeOpacity',
  'stroke-width': 'strokeWidth',
  'text-anchor': 'textAnchor',
  'text-decoration': 'textDecoration',
  'text-rendering': 'textRendering',
  'underline-position': 'underlinePosition',
  'unicode-bidi': 'unicodeBidi',
  'vector-effect': 'vectorEffect',
  'word-spacing': 'wordSpacing',
  'writing-mode': 'writingMode',
  'xlink:href': 'xlinkHref',
  class: 'className',
};

const VOID_TAGS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr',
]);

function cssInlineToObjectLiteral(styleStr: string): string {
  const pairs = styleStr
    .split(';')
    .map((p) => p.trim())
    .filter(Boolean)
    .map((decl) => {
      const idx = decl.indexOf(':');
      if (idx === -1) return null;
      const rawKey = decl.slice(0, idx).trim();
      const rawVal = decl.slice(idx + 1).trim();
      const camelKey = rawKey.replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase());
      const numMatch = rawVal.match(/^(\d+(?:\.\d+)?)px$/);
      const formattedVal = numMatch ? numMatch[1] : JSON.stringify(rawVal);
      return `${camelKey}: ${formattedVal}`;
    })
    .filter(Boolean);
  return `{{ ${pairs.join(', ')} }}`;
}

function formatJsxAttr(name: string, val: string, isSvg: boolean): string {
  const lower = name.toLowerCase();
  if (lower === 'xmlns') return '';
  if (lower === 'style') {
    return `style=${cssInlineToObjectLiteral(val)}`;
  }
  if (lower.startsWith('on')) {
    const handlerName = `on${name.slice(2, 3).toUpperCase()}${name.slice(3)}`;
    return `${handlerName}={() => { /* ${val} */ }}`;
  }
  const mapped = (isSvg ? SVG_ATTR_MAP[lower] : HTML_ATTR_MAP[lower]) ??
    (lower.includes('-') && !lower.startsWith('data-') && !lower.startsWith('aria-')
      ? lower.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())
      : name);

  if (val === '' && (lower === 'readonly' || lower === 'disabled' || lower === 'checked' || lower === 'required')) {
    return mapped;
  }
  return `${mapped}=${JSON.stringify(val)}`;
}

function serializeElementToJsx(el: Element, indent: number, isSvgRoot: boolean, isReactNative = false): string {
  const pad = '  '.repeat(indent);
  const rawTag = el.tagName.toLowerCase();
  const rnTagMap: Record<string, string> = {
    svg: 'Svg', path: 'Path', circle: 'Circle', rect: 'Rect', line: 'Line',
    polyline: 'Polyline', polygon: 'Polygon', ellipse: 'Ellipse', g: 'G',
    defs: 'Defs', lineargradient: 'LinearGradient', radialgradient: 'RadialGradient',
    stop: 'Stop', text: 'Text', tspan: 'TSpan', mask: 'Mask', clippath: 'ClipPath', use: 'Use',
  };
  const tag = isReactNative ? (rnTagMap[rawTag] ?? toPascal(rawTag)) : rawTag;

  const attrs: string[] = [];
  for (const attr of Array.from(el.attributes)) {
    if (isReactNative && attr.name.toLowerCase() === 'class') continue;
    const formatted = formatJsxAttr(attr.name, attr.value, isSvgRoot || isReactNative);
    if (formatted) attrs.push(formatted);
  }
  if (indent === 2 && rawTag === 'svg') {
    attrs.push('{...props}');
  }

  const attrStr = attrs.length > 0 ? ` ${attrs.join(' ')}` : '';
  const children = Array.from(el.childNodes).filter(
    (n) => n.nodeType === Node.ELEMENT_NODE || (n.nodeType === Node.TEXT_NODE && (n.textContent ?? '').trim().length > 0)
  );

  if (children.length === 0 && (isSvgRoot || VOID_TAGS.has(rawTag))) {
    return `${pad}<${tag}${attrStr} />`;
  }
  if (children.length === 1 && children[0].nodeType === Node.TEXT_NODE) {
    return `${pad}<${tag}${attrStr}>${(children[0].textContent ?? '').trim()}</${tag}>`;
  }
  if (children.length === 0) {
    return `${pad}<${tag}${attrStr} />`;
  }

  const inner = children
    .map((child) => {
      if (child.nodeType === Node.TEXT_NODE) {
        return `${'  '.repeat(indent + 1)}${(child.textContent ?? '').trim()}`;
      }
      return serializeElementToJsx(child as Element, indent + 1, isSvgRoot, isReactNative);
    })
    .join('\n');
  return `${pad}<${tag}${attrStr}>\n${inner}\n${pad}</${tag}>`;
}

function collectRnSvgImports(el: Element, set: Set<string>) {
  const rnTagMap: Record<string, string> = {
    svg: 'Svg', path: 'Path', circle: 'Circle', rect: 'Rect', line: 'Line',
    polyline: 'Polyline', polygon: 'Polygon', ellipse: 'Ellipse', g: 'G',
    defs: 'Defs', lineargradient: 'LinearGradient', radialgradient: 'RadialGradient',
    stop: 'Stop', text: 'Text', tspan: 'TSpan', mask: 'Mask', clippath: 'ClipPath', use: 'Use',
  };
  const tag = rnTagMap[el.tagName.toLowerCase()];
  if (tag) set.add(tag);
  for (const child of Array.from(el.children)) {
    collectRnSvgImports(child, set);
  }
}

function convertSvg(svgInput: string, reactNative: boolean): string {
  const doc = new DOMParser().parseFromString(svgInput.trim(), 'image/svg+xml');
  const parserErr = doc.querySelector('parsererror');
  if (parserErr || !doc.documentElement || doc.documentElement.tagName.toLowerCase() !== 'svg') {
    throw new Error('Invalid SVG XML markup.');
  }
  const jsxBody = serializeElementToJsx(doc.documentElement, 2, true, reactNative);
  if (!reactNative) {
    return `import React from 'react';\n\nexport function SvgComponent(props: React.SVGProps<SVGSVGElement>) {\n  return (\n${jsxBody}\n  );\n}\n`;
  }
  const used = new Set<string>();
  collectRnSvgImports(doc.documentElement, used);
  const others = [...used].filter((t) => t !== 'Svg');
  const importLine = others.length > 0
    ? `import Svg, { ${others.join(', ')} } from 'react-native-svg';`
    : `import Svg from 'react-native-svg';`;
  return `import React from 'react';\n${importLine}\n\nexport function SvgComponent(props: any) {\n  return (\n${jsxBody}\n  );\n}\n`;
}

function convertHtmlToJsx(htmlInput: string): string {
  const doc = new DOMParser().parseFromString(htmlInput.trim(), 'text/html');
  const nodes = Array.from(doc.body.children);
  if (nodes.length === 0) throw new Error('No HTML elements found.');
  const rendered = nodes.map((el) => serializeElementToJsx(el, 2, el.tagName.toLowerCase() === 'svg', false)).join('\n');
  if (nodes.length === 1) {
    return `export function Component() {\n  return (\n${rendered}\n  );\n}\n`;
  }
  return `export function Component() {\n  return (\n    <>\n${rendered}\n    </>\n  );\n}\n`;
}

function serializeHtmlToPug(el: Element, indent: number): string {
  const pad = '  '.repeat(indent);
  const tag = el.tagName.toLowerCase();
  const id = el.getAttribute('id');
  const cls = el.getAttribute('class')?.trim().split(/\s+/).filter(Boolean) ?? [];
  let head = tag === 'div' && (id || cls.length > 0) ? '' : tag;
  if (id) head += `#${id}`;
  if (cls.length) head += `.${cls.join('.')}`;

  const attrs: string[] = [];
  for (const attr of Array.from(el.attributes)) {
    if (attr.name === 'id' || attr.name === 'class') continue;
    attrs.push(attr.value === '' ? attr.name : `${attr.name}=${JSON.stringify(attr.value)}`);
  }
  if (attrs.length > 0) head += `(${attrs.join(', ')})`;

  const children = Array.from(el.childNodes).filter(
    (n) => n.nodeType === Node.ELEMENT_NODE || (n.nodeType === Node.TEXT_NODE && (n.textContent ?? '').trim().length > 0)
  );
  if (children.length === 1 && children[0].nodeType === Node.TEXT_NODE) {
    return `${pad}${head} ${(children[0].textContent ?? '').trim()}`;
  }
  const lines = [`${pad}${head}`];
  for (const ch of children) {
    if (ch.nodeType === Node.TEXT_NODE) {
      lines.push(`${'  '.repeat(indent + 1)}| ${(ch.textContent ?? '').trim()}`);
    } else {
      lines.push(serializeHtmlToPug(ch as Element, indent + 1));
    }
  }
  return lines.join('\n');
}

function convertHtmlToPug(htmlInput: string): string {
  const doc = new DOMParser().parseFromString(htmlInput.trim(), 'text/html');
  const nodes = Array.from(doc.body.children);
  if (nodes.length === 0) throw new Error('No HTML elements found.');
  return nodes.map((el) => serializeHtmlToPug(el, 0)).join('\n');
}

// ============================================================================
// STRUCTURAL SCHEMA AST FOR JSON & JSON SCHEMA TRANSFORMS
// ============================================================================

type ShapeNode =
  | { kind: 'string'; format?: string; enumVals?: string[] }
  | { kind: 'number'; integer: boolean }
  | { kind: 'boolean' }
  | { kind: 'null' }
  | { kind: 'any' }
  | { kind: 'array'; item: ShapeNode }
  | { kind: 'object'; name: string; fields: { key: string; optional: boolean; node: ShapeNode }[] };

function inferShapeFromValue(val: unknown, nameHint: string): ShapeNode {
  if (val === null) return { kind: 'null' };
  if (typeof val === 'boolean') return { kind: 'boolean' };
  if (typeof val === 'number') return { kind: 'number', integer: Number.isInteger(val) };
  if (typeof val === 'string') {
    const isIso = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})/.test(val);
    return { kind: 'string', format: isIso ? 'date-time' : undefined };
  }
  if (Array.isArray(val)) {
    if (val.length === 0) return { kind: 'array', item: { kind: 'any' } };
    const itemName = singularize(toPascal(nameHint));
    const shapes = val.map((item) => inferShapeFromValue(item, itemName));
    const firstObj = shapes.find((s) => s.kind === 'object');
    if (firstObj && shapes.every((s) => s.kind === 'object')) {
      const mergedMap = new Map<string, { counts: number; node: ShapeNode }>();
      for (const s of shapes) {
        if (s.kind !== 'object') continue;
        for (const f of s.fields) {
          const prev = mergedMap.get(f.key);
          mergedMap.set(f.key, { counts: (prev?.counts ?? 0) + 1, node: prev?.node ?? f.node });
        }
      }
      const fields = [...mergedMap.entries()].map(([key, info]) => ({
        key,
        optional: info.counts < shapes.length,
        node: info.node,
      }));
      return { kind: 'array', item: { kind: 'object', name: itemName, fields } };
    }
    return { kind: 'array', item: shapes[0] };
  }
  if (typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    const fields = Object.entries(obj).map(([key, v]) => ({
      key,
      optional: v === null || v === undefined,
      node: inferShapeFromValue(v, toPascal(key)),
    }));
    return { kind: 'object', name: toPascal(nameHint), fields };
  }
  return { kind: 'any' };
}

function shapeFromJsonSchema(schema: Record<string, unknown>, nameHint: string): ShapeNode {
  if (Array.isArray(schema.enum) && schema.enum.every((x) => typeof x === 'string')) {
    return { kind: 'string', enumVals: schema.enum as string[] };
  }
  const t = Array.isArray(schema.type) ? schema.type[0] : schema.type;
  if (t === 'string') return { kind: 'string', format: typeof schema.format === 'string' ? schema.format : undefined };
  if (t === 'integer') return { kind: 'number', integer: true };
  if (t === 'number') return { kind: 'number', integer: false };
  if (t === 'boolean') return { kind: 'boolean' };
  if (t === 'null') return { kind: 'null' };
  if (t === 'array') {
    const items = (schema.items && typeof schema.items === 'object' ? schema.items : {}) as Record<string, unknown>;
    return { kind: 'array', item: shapeFromJsonSchema(items, singularize(nameHint)) };
  }
  if (t === 'object' || schema.properties) {
    const props = (schema.properties && typeof schema.properties === 'object' ? schema.properties : {}) as Record<string, Record<string, unknown>>;
    const reqSet = new Set(Array.isArray(schema.required) ? schema.required.map(String) : []);
    const objName = typeof schema.title === 'string' ? toPascal(schema.title) : toPascal(nameHint);
    const fields = Object.entries(props).map(([key, propSchema]) => ({
      key,
      optional: reqSet.size > 0 ? !reqSet.has(key) : false,
      node: shapeFromJsonSchema(propSchema ?? {}, toPascal(key)),
    }));
    return { kind: 'object', name: objName, fields };
  }
  return { kind: 'any' };
}

function collectObjectShapes(node: ShapeNode, out: Extract<ShapeNode, { kind: 'object' }>[] = []): Extract<ShapeNode, { kind: 'object' }>[] {
  if (node.kind === 'object') {
    for (const f of node.fields) collectObjectShapes(f.node, out);
    if (!out.some((o) => o.name === node.name)) out.push(node);
  } else if (node.kind === 'array') {
    collectObjectShapes(node.item, out);
  }
  return out;
}

function emitTsType(node: ShapeNode, flow = false): string {
  if (node.kind === 'string') return node.enumVals?.length ? node.enumVals.map((v) => JSON.stringify(v)).join(' | ') : 'string';
  if (node.kind === 'number') return 'number';
  if (node.kind === 'boolean') return 'boolean';
  if (node.kind === 'null') return 'null';
  if (node.kind === 'any') return flow ? 'any' : 'unknown';
  if (node.kind === 'array') {
    const inner = emitTsType(node.item, flow);
    return flow ? `Array<${inner}>` : `${inner.includes('|') ? `(${inner})` : inner}[]`;
  }
  return node.name;
}

function emitZod(node: ShapeNode): string {
  if (node.kind === 'string') {
    if (node.enumVals?.length) return `z.enum([${node.enumVals.map((v) => JSON.stringify(v)).join(', ')}])`;
    if (node.format === 'date-time') return 'z.string().datetime()';
    return 'z.string()';
  }
  if (node.kind === 'number') return node.integer ? 'z.number().int()' : 'z.number()';
  if (node.kind === 'boolean') return 'z.boolean()';
  if (node.kind === 'null') return 'z.null()';
  if (node.kind === 'any') return 'z.unknown()';
  if (node.kind === 'array') return `z.array(${emitZod(node.item)})`;
  return `${node.name}Schema`;
}

function emitIoTs(node: ShapeNode): string {
  if (node.kind === 'string') return 't.string';
  if (node.kind === 'number') return 't.number';
  if (node.kind === 'boolean') return 't.boolean';
  if (node.kind === 'null') return 't.null';
  if (node.kind === 'any') return 't.unknown';
  if (node.kind === 'array') return `t.array(${emitIoTs(node.item)})`;
  return `${node.name}Codec`;
}

function emitMobx(node: ShapeNode): string {
  if (node.kind === 'string') return 'types.string';
  if (node.kind === 'number') return 'types.number';
  if (node.kind === 'boolean') return 'types.boolean';
  if (node.kind === 'null') return 'types.null';
  if (node.kind === 'any') return 'types.frozen()';
  if (node.kind === 'array') return `types.array(${emitMobx(node.item)})`;
  return `${node.name}Model`;
}

function emitSarcastic(node: ShapeNode): string {
  if (node.kind === 'string') return 'is.string';
  if (node.kind === 'number') return 'is.number';
  if (node.kind === 'boolean') return 'is.boolean';
  if (node.kind === 'null') return 'is.null';
  if (node.kind === 'any') return 'is.anything';
  if (node.kind === 'array') return `is.arrayOf(${emitSarcastic(node.item)})`;
  return `${toCamel(node.name)}Shape`;
}

function emitPropTypes(node: ShapeNode, indent = 2): string {
  if (node.kind === 'string') return 'PropTypes.string';
  if (node.kind === 'number') return 'PropTypes.number';
  if (node.kind === 'boolean') return 'PropTypes.bool';
  if (node.kind === 'null' || node.kind === 'any') return 'PropTypes.any';
  if (node.kind === 'array') return `PropTypes.arrayOf(${emitPropTypes(node.item, indent)})`;
  const pad = ' '.repeat(indent);
  const inner = node.fields
    .map((f) => `${' '.repeat(indent + 2)}${f.key}: ${emitPropTypes(f.node, indent + 2)}${f.optional ? '' : '.isRequired'},`)
    .join('\n');
  return `PropTypes.shape({\n${inner}\n${pad}})`;
}

function emitGoType(node: ShapeNode): string {
  if (node.kind === 'string') return 'string';
  if (node.kind === 'number') return node.integer ? 'int64' : 'float64';
  if (node.kind === 'boolean') return 'bool';
  if (node.kind === 'array') return `[]${emitGoType(node.item)}`;
  if (node.kind === 'object') return node.name;
  return 'interface{}';
}

function emitRustType(node: ShapeNode): string {
  if (node.kind === 'string') return 'String';
  if (node.kind === 'number') return node.integer ? 'i64' : 'f64';
  if (node.kind === 'boolean') return 'bool';
  if (node.kind === 'array') return `Vec<${emitRustType(node.item)}>`;
  if (node.kind === 'object') return node.name;
  return 'serde_json::Value';
}

function emitJavaType(node: ShapeNode): string {
  if (node.kind === 'string') return 'String';
  if (node.kind === 'number') return node.integer ? 'long' : 'double';
  if (node.kind === 'boolean') return 'boolean';
  if (node.kind === 'array') return `List<${emitJavaType(node.item).replace('long', 'Long').replace('double', 'Double').replace('boolean', 'Boolean')}>`;
  if (node.kind === 'object') return node.name;
  return 'Object';
}

function emitKotlinType(node: ShapeNode): string {
  if (node.kind === 'string') return 'String';
  if (node.kind === 'number') return node.integer ? 'Long' : 'Double';
  if (node.kind === 'boolean') return 'Boolean';
  if (node.kind === 'array') return `List<${emitKotlinType(node.item)}>`;
  if (node.kind === 'object') return node.name;
  return 'Any?';
}

function emitScalaType(node: ShapeNode): string {
  if (node.kind === 'string') return 'String';
  if (node.kind === 'number') return node.integer ? 'Long' : 'Double';
  if (node.kind === 'boolean') return 'Boolean';
  if (node.kind === 'array') return `Seq[${emitScalaType(node.item)}]`;
  if (node.kind === 'object') return node.name;
  return 'Any';
}

function emitGraphqlType(node: ShapeNode): string {
  if (node.kind === 'string') return 'String';
  if (node.kind === 'number') return node.integer ? 'Int' : 'Float';
  if (node.kind === 'boolean') return 'Boolean';
  if (node.kind === 'array') return `[${emitGraphqlType(node.item)}]`;
  if (node.kind === 'object') return node.name;
  return 'String';
}

function emitJsonSchemaFromShape(node: ShapeNode): Record<string, unknown> {
  if (node.kind === 'string') return { type: 'string', ...(node.format ? { format: node.format } : {}) };
  if (node.kind === 'number') return { type: node.integer ? 'integer' : 'number' };
  if (node.kind === 'boolean') return { type: 'boolean' };
  if (node.kind === 'null') return { type: 'null' };
  if (node.kind === 'array') return { type: 'array', items: emitJsonSchemaFromShape(node.item) };
  if (node.kind === 'object') {
    const properties: Record<string, unknown> = {};
    const required: string[] = [];
    for (const f of node.fields) {
      properties[f.key] = emitJsonSchemaFromShape(f.node);
      if (!f.optional) required.push(f.key);
    }
    return { type: 'object', properties, ...(required.length ? { required } : {}) };
  }
  return {};
}

function emitBigQuerySchema(fields: Extract<ShapeNode, { kind: 'object' }>['fields']): unknown[] {
  return fields.map((f) => {
    const unwrap = (n: ShapeNode, mode: 'NULLABLE' | 'REPEATED' | 'REQUIRED'): Record<string, unknown> => {
      if (n.kind === 'array') return unwrap(n.item, 'REPEATED');
      if (n.kind === 'object') {
        return { name: f.key, type: 'RECORD', mode, fields: emitBigQuerySchema(n.fields) };
      }
      const bqType =
        n.kind === 'boolean' ? 'BOOL'
          : n.kind === 'number' ? (n.integer ? 'INT64' : 'FLOAT64')
            : n.kind === 'string' && n.format === 'date-time' ? 'TIMESTAMP'
              : 'STRING';
      return { name: f.key, type: bqType, mode };
    };
    return unwrap(f.node, f.optional ? 'NULLABLE' : 'REQUIRED');
  });
}

function runJsonShapeTransform(rootShape: ShapeNode, target: TransformId): string {
  const normalizedRoot: Extract<ShapeNode, { kind: 'object' }> =
    rootShape.kind === 'object'
      ? rootShape
      : rootShape.kind === 'array' && rootShape.item.kind === 'object'
        ? rootShape.item
        : { kind: 'object', name: 'Root', fields: [{ key: 'value', optional: false, node: rootShape }] };

  const objects = collectObjectShapes(normalizedRoot);

  switch (target) {
    case 'json-to-typescript':
    case 'json-schema-to-ts':
      return objects
        .map((obj) => `export interface ${obj.name} {\n${obj.fields.map((f) => `  ${f.key}${f.optional ? '?' : ''}: ${emitTsType(f.node, false)};`).join('\n')}\n}`)
        .join('\n\n');

    case 'json-to-flow':
      return `// @flow\n\n` + objects
        .map((obj) => `export type ${obj.name} = {\n${obj.fields.map((f) => `  ${f.key}${f.optional ? '?' : ''}: ${emitTsType(f.node, true)},`).join('\n')}\n};`)
        .join('\n\n');

    case 'json-to-zod':
    case 'json-schema-to-zod':
      return `import { z } from 'zod';\n\n` + objects
        .map((obj) => `export const ${obj.name}Schema = z.object({\n${obj.fields.map((f) => `  ${f.key}: ${emitZod(f.node)}${f.optional ? '.optional()' : ''},`).join('\n')}\n});\n\nexport type ${obj.name} = z.infer<typeof ${obj.name}Schema>;`)
        .join('\n\n');

    case 'json-to-io-ts':
      return `import * as t from 'io-ts';\n\n` + objects
        .map((obj) => `export const ${obj.name}Codec = t.type({\n${obj.fields.map((f) => `  ${f.key}: ${emitIoTs(f.node)},`).join('\n')}\n});\n\nexport type ${obj.name} = t.TypeOf<typeof ${obj.name}Codec>;`)
        .join('\n\n');

    case 'json-to-go-struct':
    case 'json-to-go-bson': {
      const tagKey = target === 'json-to-go-bson' ? 'bson' : 'json';
      return `package main\n\n` + [...objects].reverse()
        .map((obj) => `type ${obj.name} struct {\n${obj.fields.map((f) => `\t${toPascal(f.key)} ${emitGoType(f.node)} \`${tagKey}:"${f.key}${f.optional ? ',omitempty' : ''}"\``).join('\n')}\n}`)
        .join('\n\n');
    }

    case 'json-to-rust-serde':
      return `use serde::{Deserialize, Serialize};\n\n` + [...objects].reverse()
        .map((obj) => `#[derive(Debug, Clone, Serialize, Deserialize)]\npub struct ${obj.name} {\n${obj.fields.map((f) => {
          const rType = emitRustType(f.node);
          const wrapped = f.optional ? `Option<${rType}>` : rType;
          const snake = toSnake(f.key);
          const rename = snake !== f.key ? `    #[serde(rename = "${f.key}")]\n` : '';
          return `${rename}    pub ${snake}: ${wrapped},`;
        }).join('\n')}\n}`)
        .join('\n\n');

    case 'json-to-java':
      return `import java.util.List;\n\n` + [...objects].reverse()
        .map((obj) => `public class ${obj.name} {\n${obj.fields.map((f) => `    private ${emitJavaType(f.node)} ${toCamel(f.key)};`).join('\n')}\n\n${obj.fields.map((f) => {
          const jt = emitJavaType(f.node);
          const pascal = toPascal(f.key);
          const camel = toCamel(f.key);
          return `    public ${jt} get${pascal}() { return ${camel}; }\n    public void set${pascal}(${jt} value) { this.${camel} = value; }`;
        }).join('\n')}\n}`)
        .join('\n\n');

    case 'json-to-kotlin':
      return [...objects].reverse()
        .map((obj) => `data class ${obj.name}(\n${obj.fields.map((f) => `    val ${toCamel(f.key)}: ${emitKotlinType(f.node)}${f.optional ? '? = null' : ''}`).join(',\n')}\n)`)
        .join('\n\n');

    case 'json-to-scala':
      return [...objects].reverse()
        .map((obj) => `case class ${obj.name}(\n${obj.fields.map((f) => `  ${toCamel(f.key)}: ${f.optional ? `Option[${emitScalaType(f.node)}]` : emitScalaType(f.node)}`).join(',\n')}\n)`)
        .join('\n\n');

    case 'json-to-graphql':
      return [...objects].reverse()
        .map((obj) => `type ${obj.name} {\n${obj.fields.map((f) => `  ${f.key}: ${emitGraphqlType(f.node)}${f.optional ? '' : '!'}`).join('\n')}\n}`)
        .join('\n\n');

    case 'json-to-bigquery':
      return JSON.stringify(emitBigQuerySchema(normalizedRoot.fields), null, 2);

    case 'json-to-jsdoc':
      return objects
        .map((obj) => `/**\n * @typedef {Object} ${obj.name}\n${obj.fields.map((f) => ` * @property {${emitTsType(f.node)}} ${f.optional ? `[${f.key}]` : f.key}`).join('\n')}\n */`)
        .join('\n\n');

    case 'json-to-json-schema':
      return JSON.stringify(
        { $schema: 'https://json-schema.org/draft/2020-12/schema', title: normalizedRoot.name, ...emitJsonSchemaFromShape(normalizedRoot) },
        null,
        2
      );

    case 'json-to-mobx':
      return `import { types, Instance } from 'mobx-state-tree';\n\n` + objects
        .map((obj) => `export const ${obj.name}Model = types.model('${obj.name}', {\n${obj.fields.map((f) => `  ${f.key}: ${f.optional ? `types.maybe(${emitMobx(f.node)})` : emitMobx(f.node)},`).join('\n')}\n});`)
        .join('\n\n') + `\n\nexport type ${normalizedRoot.name}Instance = Instance<typeof ${normalizedRoot.name}Model>;`;

    case 'json-to-mongoose': {
      const emitMongooseType = (n: ShapeNode): string => {
        if (n.kind === 'string') return n.format === 'date-time' ? 'Date' : 'String';
        if (n.kind === 'number') return 'Number';
        if (n.kind === 'boolean') return 'Boolean';
        if (n.kind === 'array') return `[${emitMongooseType(n.item)}]`;
        if (n.kind === 'object') return `${toPascal(n.name)}Schema`;
        return 'Schema.Types.Mixed';
      };
      return `import { Schema, model } from 'mongoose';\n\n` + objects
        .map((obj) => `const ${obj.name}Schema = new Schema({\n${obj.fields.map((f) => `  ${f.key}: { type: ${emitMongooseType(f.node)}${f.optional ? '' : ', required: true'} },`).join('\n')}\n});`)
        .join('\n\n') + `\n\nexport const ${normalizedRoot.name}Model = model('${normalizedRoot.name}', ${normalizedRoot.name}Schema);`;
    }

    case 'json-to-mysql':
      return [...objects].reverse()
        .map((obj) => {
          const table = toSnake(obj.name);
          const cols = obj.fields.map((f) => {
            const sqlType =
              f.node.kind === 'boolean' ? 'TINYINT(1)'
                : f.node.kind === 'number' ? (f.node.integer ? 'BIGINT' : 'DECIMAL(18,4)')
                  : f.node.kind === 'object' || f.node.kind === 'array' ? 'JSON'
                    : f.node.kind === 'string' && f.node.format === 'date-time' ? 'DATETIME'
                      : 'VARCHAR(255)';
            return `  \`${toSnake(f.key)}\` ${sqlType}${f.optional ? ' NULL' : ' NOT NULL'}`;
          });
          return `CREATE TABLE \`${table}\` (\n${cols.join(',\n')}\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`;
        })
        .join('\n\n');

    case 'json-to-proptypes':
      return `import PropTypes from 'prop-types';\n\nexport const ${normalizedRoot.name}PropTypes = ${emitPropTypes(normalizedRoot, 0)};\n`;

    case 'json-to-sarcastic':
      return `import is from 'sarcastic';\n\n` + objects
        .map((obj) => `export const ${toCamel(obj.name)}Shape = is.shape({\n${obj.fields.map((f) => `  ${f.key}: ${f.optional ? `is.maybe(${emitSarcastic(f.node)})` : emitSarcastic(f.node)},`).join('\n')}\n});`)
        .join('\n\n');

    case 'json-schema-to-openapi': {
      const schemaObj = emitJsonSchemaFromShape(normalizedRoot);
      return yaml.dump({
        openapi: '3.0.3',
        info: { title: `${normalizedRoot.name} API`, version: '1.0.0' },
        components: { schemas: { [normalizedRoot.name]: schemaObj } },
      }, { indent: 2 });
    }

    case 'json-schema-to-protobuf': {
      const emitProtoType = (n: ShapeNode): string => {
        if (n.kind === 'string') return 'string';
        if (n.kind === 'number') return n.integer ? 'int64' : 'double';
        if (n.kind === 'boolean') return 'bool';
        if (n.kind === 'array') return `repeated ${emitProtoType(n.item)}`;
        if (n.kind === 'object') return n.name;
        return 'string';
      };
      return `syntax = "proto3";\n\n` + [...objects].reverse()
        .map((obj) => `message ${obj.name} {\n${obj.fields.map((f, i) => `  ${f.node.kind === 'array' ? emitProtoType(f.node) : `${f.optional ? 'optional ' : ''}${emitProtoType(f.node)}`} ${toSnake(f.key)} = ${i + 1};`).join('\n')}\n}`)
        .join('\n\n');
    }

    default:
      return '';
  }
}

// ============================================================================
// CSS TRANSFORMS
// ============================================================================

const CSS_TW_MAP: Record<string, (val: string) => string> = {
  display: (v) => ({ flex: 'flex', grid: 'grid', block: 'block', 'inline-block': 'inline-block', inline: 'inline', none: 'hidden' }[v] ?? `[display:${v}]`),
  'flex-direction': (v) => ({ row: 'flex-row', column: 'flex-col', 'row-reverse': 'flex-row-reverse', 'column-reverse': 'flex-col-reverse' }[v] ?? ''),
  'align-items': (v) => ({ center: 'items-center', 'flex-start': 'items-start', start: 'items-start', 'flex-end': 'items-end', end: 'items-end', stretch: 'items-stretch' }[v] ?? ''),
  'justify-content': (v) => ({ center: 'justify-center', 'space-between': 'justify-between', 'space-around': 'justify-around', 'flex-start': 'justify-start', 'flex-end': 'justify-end' }[v] ?? ''),
  'font-weight': (v) => ({ '400': 'font-normal', normal: 'font-normal', '500': 'font-medium', '600': 'font-semibold', '700': 'font-bold', bold: 'font-bold', '800': 'font-extrabold' }[v] ?? `font-[${v}]`),
  'text-align': (v) => ({ left: 'text-left', center: 'text-center', right: 'text-right', justify: 'text-justify' }[v] ?? ''),
  position: (v) => v,
  overflow: (v) => `overflow-${v}`,
  cursor: (v) => `cursor-${v}`,
  color: (v) => `text-[${v}]`,
  'background-color': (v) => `bg-[${v}]`,
  background: (v) => `bg-[${v}]`,
  'border-radius': (v) => ({ '0px': 'rounded-none', '4px': 'rounded', '6px': 'rounded-md', '8px': 'rounded-lg', '12px': 'rounded-xl', '16px': 'rounded-2xl', '9999px': 'rounded-full', '50%': 'rounded-full' }[v] ?? `rounded-[${v}]`),
  'font-size': (v) => ({ '12px': 'text-xs', '14px': 'text-sm', '16px': 'text-base', '18px': 'text-lg', '20px': 'text-xl', '24px': 'text-2xl' }[v] ?? `text-[${v}]`),
  gap: (v) => ({ '4px': 'gap-1', '8px': 'gap-2', '12px': 'gap-3', '16px': 'gap-4', '24px': 'gap-6', '32px': 'gap-8' }[v] ?? `gap-[${v}]`),
  width: (v) => (v === '100%' ? 'w-full' : `w-[${v}]`),
  height: (v) => (v === '100%' ? 'h-full' : `h-[${v}]`),
};

function pxToTwSpacing(px: string, prefix: string): string {
  const parts = px.trim().split(/\s+/);
  const mapUnit = (u: string) => ({ '0': '0', '0px': '0', '4px': '1', '8px': '2', '12px': '3', '16px': '4', '20px': '5', '24px': '6', '32px': '8', '40px': '10', '48px': '12' }[u] ?? `[${u}]`);
  if (parts.length === 1) return `${prefix}-${mapUnit(parts[0])}`;
  if (parts.length === 2) return `${prefix}y-${mapUnit(parts[0])} ${prefix}x-${mapUnit(parts[1])}`;
  return `${prefix}-[${parts.join('_')}]`;
}

function parseCssBlocks(css: string): { selector: string; props: [string, string][] }[] {
  const blocks: { selector: string; props: [string, string][] }[] = [];
  const re = /([^{}]+)\{([^}]*)\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(css)) !== null) {
    const selector = m[1].trim();
    const props = m[2]
      .split(';')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((decl): [string, string] | null => {
        const i = decl.indexOf(':');
        if (i === -1) return null;
        return [decl.slice(0, i).trim().toLowerCase(), decl.slice(i + 1).trim()];
      })
      .filter((x): x is [string, string] => Boolean(x));
    blocks.push({ selector, props });
  }
  if (blocks.length === 0 && css.includes(':')) {
    const props = css
      .split(';')
      .map((l) => l.trim())
      .filter(Boolean)
      .map((decl): [string, string] | null => {
        const i = decl.indexOf(':');
        return i === -1 ? null : [decl.slice(0, i).trim().toLowerCase(), decl.slice(i + 1).trim()];
      })
      .filter((x): x is [string, string] => Boolean(x));
    blocks.push({ selector: '.styles', props });
  }
  return blocks;
}

function runCssTransform(cssInput: string, target: 'css-to-js' | 'css-to-tailwind' | 'css-to-template-literal'): string {
  const blocks = parseCssBlocks(cssInput);
  if (blocks.length === 0) throw new Error('No valid CSS rules found.');

  if (target === 'css-to-template-literal') {
    return blocks
      .map((b) => {
        const varName = toCamel(b.selector.replace(/^[.#]/, '')) || 'styles';
        const body = b.props.map(([k, v]) => `  ${k}: ${v};`).join('\n');
        return `import { css } from 'styled-components';\n\nexport const ${varName} = css\`\n${body}\n\`;`;
      })
      .join('\n\n');
  }

  if (target === 'css-to-tailwind') {
    return blocks
      .map((b) => {
        const classes = b.props.map(([k, v]) => {
          if (k === 'padding') return pxToTwSpacing(v, 'p');
          if (k === 'margin') return pxToTwSpacing(v, 'm');
          if (CSS_TW_MAP[k]) return CSS_TW_MAP[k](v);
          return `[${k}:${v.replace(/\s+/g, '_')}]`;
        }).filter(Boolean);
        return `/* ${b.selector} */\nclassName="${classes.join(' ')}"`;
      })
      .join('\n\n');
  }

  const outObj: Record<string, Record<string, string | number>> = {};
  for (const b of blocks) {
    const key = toCamel(b.selector.replace(/^[.#]/, '')) || 'root';
    const inner: Record<string, string | number> = {};
    for (const [k, v] of b.props) {
      const camel = k.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
      const pxMatch = v.match(/^(\d+(?:\.\d+)?)px$/);
      inner[camel] = pxMatch ? Number(pxMatch[1]) : v;
    }
    outObj[key] = inner;
  }
  return `export const styles = ${JSON.stringify(outObj, null, 2)};\n`;
}

// ============================================================================
// SAFE JS OBJECT LITERAL PARSER (NO EVAL) + JS -> TS
// ============================================================================

function parseJsLiteralToJsonValue(raw: string): unknown {
  let s = raw
    .trim()
    .replace(/\/\/.*$/gm, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^(export\s+default\s+|export\s+(const|let|var)\s+\w+\s*=\s*|(const|let|var)\s+\w+\s*=\s*|module\.exports\s*=\s*)/, '')
    .replace(/;\s*$/, '')
    .trim();

  let i = 0;
  const skipWs = () => { while (i < s.length && /\s/.test(s[i])) i += 1; };

  const parseVal = (): unknown => {
    skipWs();
    if (i >= s.length) throw new Error('Unexpected end of JavaScript literal.');
    const ch = s[i];
    if (ch === '{') return parseObj();
    if (ch === '[') return parseArr();
    if (ch === '"' || ch === "'" || ch === '`') return parseStr(ch);
    if (ch === '-' || (ch >= '0' && ch <= '9')) return parseNum();
    const identMatch = s.slice(i).match(/^(true|false|null|undefined|Infinity|NaN)\b/);
    if (identMatch) {
      i += identMatch[0].length;
      if (identMatch[0] === 'true') return true;
      if (identMatch[0] === 'false') return false;
      return null;
    }
    throw new Error(`Unexpected token at position ${i}: "${s.slice(i, i + 16)}"`);
  };

  const parseStr = (quote: string): string => {
    i += 1;
    let out = '';
    while (i < s.length) {
      const c = s[i];
      if (c === '\\') {
        const next = s[i + 1] ?? '';
        const escMap: Record<string, string> = { n: '\n', r: '\r', t: '\t', '\\': '\\', "'": "'", '"': '"', '`': '`' };
        out += escMap[next] ?? next;
        i += 2;
        continue;
      }
      if (c === quote) { i += 1; return out; }
      out += c;
      i += 1;
    }
    throw new Error('Unterminated string literal.');
  };

  const parseNum = (): number => {
    const m = s.slice(i).match(/^-?(0x[0-9a-fA-F]+|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/);
    if (!m) throw new Error(`Invalid number at position ${i}`);
    i += m[0].length;
    return Number(m[0]);
  };

  const parseArr = (): unknown[] => {
    i += 1;
    const arr: unknown[] = [];
    skipWs();
    while (i < s.length && s[i] !== ']') {
      arr.push(parseVal());
      skipWs();
      if (s[i] === ',') {
        i += 1;
        skipWs();
        if (s[i] === ']') break;
      } else {
        break;
      }
    }
    if (s[i] !== ']') throw new Error('Expected "]" in array.');
    i += 1;
    return arr;
  };

  const parseObj = (): Record<string, unknown> => {
    i += 1;
    const obj: Record<string, unknown> = {};
    skipWs();
    while (i < s.length && s[i] !== '}') {
      skipWs();
      let key: string;
      if (s[i] === '"' || s[i] === "'" || s[i] === '`') {
        key = parseStr(s[i]);
      } else {
        const m = s.slice(i).match(/^[a-zA-Z_$][a-zA-Z0-9_$]*/);
        if (!m) throw new Error(`Expected object key at position ${i}`);
        key = m[0];
        i += key.length;
      }
      skipWs();
      if (s[i] !== ':') throw new Error(`Expected ":" after key "${key}"`);
      i += 1;
      obj[key] = parseVal();
      skipWs();
      if (s[i] === ',') {
        i += 1;
        skipWs();
        if (s[i] === '}') break;
      } else {
        break;
      }
    }
    if (s[i] !== '}') throw new Error('Expected "}" in object.');
    i += 1;
    return obj;
  };

  return parseVal();
}

function convertJsToTs(jsCode: string): string {
  // Annotate untyped function parameters/returns and infer object literal interfaces cleanly
  let out = jsCode.replace(
    /function\s+(\w+)\s*\(([^)]*)\)\s*\{/g,
    (_, fnName: string, params: string) => {
      const typedParams = params
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean)
        .map((p) => (p.includes(':') ? p : p.includes('=') ? p.replace('=', ': unknown =') : `${p}: unknown`))
        .join(', ');
      return `function ${fnName}(${typedParams}): unknown {`;
    }
  );
  out = out.replace(
    /const\s+(\w+)\s*=\s*(\{[\s\S]*?\});/g,
    (full, name: string, lit: string) => {
      try {
        const obj = parseJsLiteralToJsonValue(lit);
        const shape = inferShapeFromValue(obj, toPascal(name));
        const iface = runJsonShapeTransform(shape, 'json-to-typescript');
        return `${iface}\n\nconst ${name}: ${toPascal(name)} = ${lit};`;
      } catch {
        return full;
      }
    }
  );
  return out;
}

// ============================================================================
// GRAPHQL SDL PARSER & 9 TRANSFORMS
// ============================================================================

interface GqlField { name: string; rawType: string; baseType: string; isList: boolean; nonNull: boolean; args: string }
interface GqlTypeDef { kind: 'type' | 'input' | 'interface' | 'enum' | 'scalar' | 'union'; name: string; fields: GqlField[]; values: string[] }

function parseGraphqlSdl(sdl: string): GqlTypeDef[] {
  const clean = sdl.replace(/#.*$/gm, '');
  const defs: GqlTypeDef[] = [];

  for (const m of clean.matchAll(/\bscalar\s+(\w+)/g)) {
    defs.push({ kind: 'scalar', name: m[1], fields: [], values: [] });
  }
  for (const m of clean.matchAll(/\bunion\s+(\w+)\s*=\s*([^\n]+)/g)) {
    defs.push({ kind: 'union', name: m[1], fields: [], values: m[2].split('|').map((s) => s.trim()).filter(Boolean) });
  }
  for (const m of clean.matchAll(/\benum\s+(\w+)\s*\{([^}]*)\}/g)) {
    defs.push({ kind: 'enum', name: m[1], fields: [], values: m[2].trim().split(/\s+/).filter(Boolean) });
  }
  for (const m of clean.matchAll(/\b(type|input|interface)\s+(\w+)(?:\s+implements\s+[^{]+)?\s*\{([^}]*)\}/g)) {
    const kind = m[1] as 'type' | 'input' | 'interface';
    const name = m[2];
    const body = m[3];
    const fields: GqlField[] = [];
    for (const line of body.split(/\r?\n/)) {
      const fm = line.trim().match(/^(\w+)(\([^)]*\))?\s*:\s*(.+)$/);
      if (!fm) continue;
      const rawType = fm[3].trim();
      const nonNull = rawType.endsWith('!');
      const isList = rawType.includes('[');
      const baseType = rawType.replace(/[[\]!]/g, '').trim();
      fields.push({ name: fm[1], rawType, baseType, isList, nonNull, args: fm[2] ?? '' });
    }
    defs.push({ kind, name, fields, values: [] });
  }

  if (defs.length === 0) throw new Error('No GraphQL types, inputs, enums, or scalars found.');
  return defs;
}

function gqlScalarToTs(base: string, javaMode = false): string {
  const mapTs: Record<string, string> = { ID: 'string', String: 'string', Int: 'number', Float: 'number', Boolean: 'boolean', DateTime: 'string' };
  const mapJava: Record<string, string> = { ID: 'String', String: 'String', Int: 'Integer', Float: 'Double', Boolean: 'Boolean', DateTime: 'Instant' };
  return (javaMode ? mapJava : mapTs)[base] ?? base;
}

function runGraphqlTransform(sdl: string, target: TransformId): string {
  const defs = parseGraphqlSdl(sdl);

  switch (target) {
    case 'graphql-to-typescript':
    case 'graphql-to-flow':
    case 'graphql-to-ts-mongodb': {
      const isFlow = target === 'graphql-to-flow';
      const isMongo = target === 'graphql-to-ts-mongodb';
      const prefix = isFlow ? '// @flow\n\n' : '';
      return prefix + defs.map((d) => {
        if (d.kind === 'scalar') return isFlow ? `export type ${d.name} = any;` : `export type ${d.name} = string;`;
        if (d.kind === 'union') return `export type ${d.name} = ${d.values.join(' | ')};`;
        if (d.kind === 'enum') {
          if (isFlow) return `export type ${d.name} = ${d.values.map((v) => JSON.stringify(v)).join(' | ')};`;
          return `export enum ${d.name} {\n${d.values.map((v) => `  ${v} = '${v}',`).join('\n')}\n}`;
        }
        const kw = isFlow ? `export type ${d.name} =` : `export interface ${d.name}`;
        const lines = d.fields.map((f) => {
          const base = isMongo && f.name === 'id' ? 'string' : gqlScalarToTs(f.baseType);
          const wrapped = f.isList ? (isFlow ? `Array<${base}>` : `${base}[]`) : base;
          const fieldName = isMongo && f.name === 'id' ? '_id' : f.name;
          return `  ${fieldName}${f.nonNull ? '' : '?'}: ${wrapped};`;
        });
        return `${kw} {\n${lines.join('\n')}\n}${isFlow ? ';' : ''}`;
      }).join('\n\n');
    }

    case 'graphql-to-java':
      return `import java.util.List;\n\n` + defs.map((d) => {
        if (d.kind === 'enum') return `public enum ${d.name} { ${d.values.join(', ')} }`;
        if (d.kind !== 'type' && d.kind !== 'input' && d.kind !== 'interface') return '';
        return `public class ${d.name} {\n${d.fields.map((f) => {
          const jt = gqlScalarToTs(f.baseType, true);
          return `    private ${f.isList ? `List<${jt}>` : jt} ${f.name};`;
        }).join('\n')}\n}`;
      }).filter(Boolean).join('\n\n');

    case 'graphql-to-resolvers':
      return `export interface Resolvers<Context = unknown> {\n` + defs
        .filter((d) => d.kind === 'type')
        .map((d) => `  ${d.name}: {\n${d.fields.map((f) => `    ${f.name}: (parent: ${d.name}, args: Record<string, unknown>, ctx: Context) => Promise<${f.isList ? `${gqlScalarToTs(f.baseType)}[]` : gqlScalarToTs(f.baseType)}${f.nonNull ? '' : ' | null'}>;`).join('\n')}\n  };`)
        .join('\n') + `\n}\n`;

    case 'graphql-to-components':
      return `import React from 'react';\n\n` + defs
        .filter((d) => d.kind === 'type')
        .map((d) => `export interface ${d.name}Props {\n  data?: {\n${d.fields.map((f) => `    ${f.name}${f.nonNull ? '' : '?'}: ${f.isList ? `${gqlScalarToTs(f.baseType)}[]` : gqlScalarToTs(f.baseType)};`).join('\n')}\n  };\n  loading?: boolean;\n}\n\nexport const ${d.name}Card: React.FC<${d.name}Props> = ({ data }) => (\n  <pre>{JSON.stringify(data, null, 2)}</pre>\n);`)
        .join('\n\n');

    case 'graphql-to-fragment-matcher': {
      const possibleTypes: Record<string, string[]> = {};
      for (const d of defs) {
        if (d.kind === 'union' || d.kind === 'interface') {
          possibleTypes[d.name] = d.values;
        }
      }
      return JSON.stringify({ possibleTypes }, null, 2);
    }

    case 'graphql-to-introspection':
      return JSON.stringify({
        __schema: {
          types: defs.map((d) => ({
            kind: d.kind.toUpperCase(),
            name: d.name,
            fields: d.fields.map((f) => ({ name: f.name, type: { name: f.baseType, nonNull: f.nonNull, list: f.isList } })),
            enumValues: d.values.map((v) => ({ name: v })),
          })),
        },
      }, null, 2);

    case 'graphql-to-ast':
      return JSON.stringify({ kind: 'Document', definitions: defs }, null, 2);

    default:
      return '';
  }
}

// ============================================================================
// JSON-LD PROCESSOR (EXPAND, COMPACT, FLATTEN, FRAME, N-QUADS, NORMALIZE)
// ============================================================================

function expandJsonLdTerm(term: string, ctx: Record<string, unknown>): { iri: string; isIdType: boolean } {
  const rawDef = ctx[term];
  if (typeof rawDef === 'string') return { iri: rawDef, isIdType: false };
  if (rawDef && typeof rawDef === 'object') {
    const obj = rawDef as Record<string, unknown>;
    return { iri: String(obj['@id'] ?? term), isIdType: obj['@type'] === '@id' };
  }
  return { iri: term.includes(':') ? term : `urn:local:${term}`, isIdType: false };
}

function expandJsonLdDoc(input: Record<string, unknown>): Record<string, unknown>[] {
  const ctx = (input['@context'] && typeof input['@context'] === 'object' ? input['@context'] : {}) as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  if (input['@id']) out['@id'] = input['@id'];
  if (input['@type']) out['@type'] = Array.isArray(input['@type']) ? input['@type'] : [input['@type']];

  for (const [k, v] of Object.entries(input)) {
    if (k === '@context' || k === '@id' || k === '@type') continue;
    const { iri, isIdType } = expandJsonLdTerm(k, ctx);
    const items = Array.isArray(v) ? v : [v];
    out[iri] = items.map((item) => {
      if (item && typeof item === 'object') return expandJsonLdDoc(item as Record<string, unknown>)[0];
      return isIdType ? { '@id': String(item) } : { '@value': item };
    });
  }
  return [out];
}

function emitNQuadsFromExpanded(expanded: Record<string, unknown>[]): string[] {
  const quads: string[] = [];
  expanded.forEach((node, idx) => {
    const subj = node['@id'] ? `<${node['@id']}>` : `_:b${idx}`;
    const types = Array.isArray(node['@type']) ? node['@type'] : [];
    for (const t of types) {
      quads.push(`${subj} <http://www.w3.org/1999/02/22-rdf-syntax-ns#type> <${t}> .`);
    }
    for (const [pred, vals] of Object.entries(node)) {
      if (pred.startsWith('@') || !Array.isArray(vals)) continue;
      for (const v of vals as Record<string, unknown>[]) {
        if (v['@id']) {
          quads.push(`${subj} <${pred}> <${v['@id']}> .`);
        } else if ('@value' in v) {
          quads.push(`${subj} <${pred}> ${JSON.stringify(String(v['@value']))} .`);
        }
      }
    }
  });
  return quads;
}

function runJsonLdTransform(rawJson: string, target: TransformId): string {
  const doc = JSON.parse(rawJson) as Record<string, unknown>;
  const expanded = expandJsonLdDoc(doc);

  if (target === 'jsonld-to-expanded') return JSON.stringify(expanded, null, 2);
  if (target === 'jsonld-to-flattened') return JSON.stringify({ '@graph': expanded }, null, 2);
  if (target === 'jsonld-to-framed') {
    const ctx = doc['@context'] ?? {};
    return JSON.stringify({ '@context': ctx, '@graph': [{ '@id': doc['@id'] ?? '_:b0', '@type': doc['@type'], ...Object.fromEntries(Object.entries(doc).filter(([k]) => !k.startsWith('@'))) }] }, null, 2);
  }
  if (target === 'jsonld-to-compacted') {
    const ctx = (doc['@context'] && typeof doc['@context'] === 'object' ? doc['@context'] : {}) as Record<string, unknown>;
    const inv = new Map<string, string>();
    for (const [k, v] of Object.entries(ctx)) {
      const iri = typeof v === 'string' ? v : String((v as Record<string, unknown>)['@id'] ?? '');
      if (iri) inv.set(iri, k);
    }
    const compacted: Record<string, unknown> = { '@context': ctx };
    const root = expanded[0] ?? {};
    if (root['@id']) compacted['@id'] = root['@id'];
    if (root['@type']) compacted['@type'] = Array.isArray(root['@type']) && root['@type'].length === 1 ? root['@type'][0] : root['@type'];
    for (const [k, v] of Object.entries(root)) {
      if (k.startsWith('@') || !Array.isArray(v)) continue;
      const shortKey = inv.get(k) ?? k;
      const simplified = (v as Record<string, unknown>[]).map((item) => item['@id'] ?? item['@value'] ?? item);
      compacted[shortKey] = simplified.length === 1 ? simplified[0] : simplified;
    }
    return JSON.stringify(compacted, null, 2);
  }
  const quads = emitNQuadsFromExpanded(expanded);
  if (target === 'jsonld-to-normalized') return [...quads].sort().join('\n');
  return quads.join('\n');
}

// ============================================================================
// TYPESCRIPT & FLOW TRANSFORMS
// ============================================================================

function stripTsToJs(tsCode: string): string {
  return tsCode
    .replace(/^\s*import\s+type\s+[^;]+;\s*\n?/gm, '')
    .replace(/^\s*(export\s+)?interface\s+\w+[^{]*\{[^}]*\}\s*\n?/gm, '')
    .replace(/^\s*(export\s+)?type\s+\w+\s*=\s*[\s\S]*?;\s*\n?/gm, '')
    .replace(/(\w)\s*\??\s*:\s*[^=),;{]+(?=[=),])/g, '$1')
    .replace(/\)\s*:\s*[^{=]+(?=\{)/g, ') ')
    .replace(/\s+as\s+[A-Za-z0-9_<>\[\]|&\s]+/g, '')
    .replace(/:\s*[A-Za-z0-9_<>\[\]|&'"{}\s]+(?=\s*=)/g, ' ')
    .replace(/readonly\s+/g, '')
    .trim();
}

function stripFlowToJs(flowCode: string): string {
  return flowCode
    .replace(/^\/\/\s*@flow\s*\n?/m, '')
    .replace(/^\s*(export\s+)?type\s+\w+\s*=\s*[\s\S]*?;\s*\n?/gm, '')
    .replace(/\+/g, '')
    .replace(/(\w)\s*\??\s*:\s*[^=),;{]+(?=[=),])/g, '$1')
    .replace(/\)\s*:\s*[^{]+(?=\{)/g, ') ')
    .trim();
}

function parseTsInterfacesToShape(tsCode: string): ShapeNode {
  const ifaceMatch = tsCode.match(/(?:interface|type)\s+(\w+)\s*=?\s*\{([^}]*)\}/);
  if (!ifaceMatch) throw new Error('Expected a TypeScript interface or object type declaration.');
  const name = ifaceMatch[1];
  const body = ifaceMatch[2];
  const fields: Extract<ShapeNode, { kind: 'object' }>['fields'] = [];
  for (const line of body.split(/[;\n]/)) {
    const clean = line.trim().replace(/^readonly\s+/, '');
    if (!clean) continue;
    const fm = clean.match(/^(\w+)(\?)?\s*:\s*(.+)$/);
    if (!fm) continue;
    const [, key, opt, rawT] = fm;
    const t = rawT.trim();
    const mapT = (s: string): ShapeNode => {
      if (s === 'string') return { kind: 'string' };
      if (s === 'number') return { kind: 'number', integer: false };
      if (s === 'boolean') return { kind: 'boolean' };
      if (s.endsWith('[]')) return { kind: 'array', item: mapT(s.slice(0, -2)) };
      if (s.includes('|') && s.includes("'")) {
        const vals = s.split('|').map((x) => x.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
        return { kind: 'string', enumVals: vals };
      }
      return { kind: 'any' };
    };
    fields.push({ key, optional: Boolean(opt), node: mapT(t) });
  }
  return { kind: 'object', name, fields };
}

function emitDtsFromTsOrFlow(code: string, fromFlow: boolean): string {
  const normalized = fromFlow
    ? code.replace(/^\/\/\s*@flow\s*\n?/m, '').replace(/(\s)\+/g, '$1').replace(/,(\s*\n)/g, ';$1')
    : code;
  const typesAndIfaces = normalized.match(/^\s*(export\s+)?(interface|type)\s+\w+[\s\S]*?(?:\n\}|;)/gm) ?? [];
  const fnSigs = [...normalized.matchAll(/^\s*(export\s+)?function\s+(\w+)\s*\(([^)]*)\)\s*(?::\s*([^\s{]+))?/gm)]
    .map((m) => `export declare function ${m[2]}(${m[3]}): ${m[4] ?? 'void'};`);
  return [...typesAndIfaces.map((t) => (t.startsWith('export') ? t : `export ${t}`)), ...fnSigs].join('\n\n') || '// No declarations detected';
}

// ============================================================================
// XML <-> JSON + CADENCE -> GO
// ============================================================================

export function xmlToJsonObject(xmlText: string): unknown {
  const doc = new DOMParser().parseFromString(xmlText.trim(), 'application/xml');
  if (doc.querySelector('parsererror')) {
    throw new Error('Malformed XML document.');
  }
  const nodeToObj = (el: Element): unknown => {
    const obj: Record<string, unknown> = {};
    for (const attr of Array.from(el.attributes)) {
      obj[`@${attr.name}`] = attr.value;
    }
    const children = Array.from(el.children);
    if (children.length === 0) {
      const text = (el.textContent ?? '').trim();
      if (Object.keys(obj).length === 0) return text;
      if (text) obj['#text'] = text;
      return obj;
    }
    for (const ch of children) {
      const val = nodeToObj(ch);
      const tag = ch.tagName;
      if (tag in obj) {
        const existing = obj[tag];
        obj[tag] = Array.isArray(existing) ? [...existing, val] : [existing, val];
      } else {
        obj[tag] = val;
      }
    }
    return obj;
  };
  return { [doc.documentElement.tagName]: nodeToObj(doc.documentElement) };
}

export function jsonToXmlString(val: unknown, rootName = 'root', indent = 0): string {
  const pad = '  '.repeat(indent);
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  if (val === null || val === undefined) return `${pad}<${rootName} />`;
  if (typeof val !== 'object') return `${pad}<${rootName}>${esc(String(val))}</${rootName}>`;
  if (Array.isArray(val)) {
    return val.map((item) => jsonToXmlString(item, singularize(rootName), indent)).join('\n');
  }
  const entries = Object.entries(val as Record<string, unknown>);
  if (indent === 0 && entries.length === 1 && typeof entries[0][1] === 'object') {
    return jsonToXmlString(entries[0][1], entries[0][0], 0);
  }
  const attrs = entries.filter(([k]) => k.startsWith('@')).map(([k, v]) => ` ${k.slice(1)}=${JSON.stringify(String(v))}`).join('');
  const children = entries.filter(([k]) => !k.startsWith('@') && k !== '#text');
  const textNode = entries.find(([k]) => k === '#text')?.[1];
  if (children.length === 0 && textNode === undefined) return `${pad}<${rootName}${attrs} />`;
  if (children.length === 0) return `${pad}<${rootName}${attrs}>${esc(String(textNode))}</${rootName}>`;
  const inner = children.map(([k, v]) => jsonToXmlString(v, k, indent + 1)).join('\n');
  return `${pad}<${rootName}${attrs}>\n${inner}\n${pad}</${rootName}>`;
}

function convertCadenceToGo(cadence: string): string {
  const structs = [...cadence.matchAll(/\b(struct|resource)\s+(\w+)\s*\{([^}]*)\}/g)];
  if (structs.length === 0) throw new Error('No Cadence struct or resource blocks found.');
  const mapCadenceType = (t: string): string => {
    if (/^U?Int\d*$/.test(t)) return t.toLowerCase();
    if (t === 'UFix64' || t === 'Fix64') return 'float64';
    if (t === 'Bool') return 'bool';
    if (t === 'Address' || t === 'String') return 'string';
    if (t.startsWith('[') && t.endsWith(']')) return `[]${mapCadenceType(t.slice(1, -1))}`;
    return t;
  };
  return `package cadence\n\n` + structs.map((m) => {
    const fields = [...m[3].matchAll(/(?:let|var)\s+(\w+)\s*:\s*([^\s/\n]+)/g)]
      .map((f) => `\t${toPascal(f[1])} ${mapCadenceType(f[2])} \`json:"${f[1]}"\``);
    return `type ${m[2]} struct {\n${fields.join('\n')}\n}`;
  }).join('\n\n');
}

// ============================================================================
// MAIN DISPATCHER FOR ALL 64 TRANSFORMS
// ============================================================================

export function runCodeTransform(id: TransformId, rawInput: string): string {
  const input = rawInput.trim();
  if (!input) return '';

  // SVG
  if (id === 'svg-to-jsx') return convertSvg(input, false);
  if (id === 'svg-to-react-native') return convertSvg(input, true);

  // HTML
  if (id === 'html-to-jsx') return convertHtmlToJsx(input);
  if (id === 'html-to-pug') return convertHtmlToPug(input);

  // JSON
  if (id.startsWith('json-to-')) {
    const parsed = JSON.parse(input) as unknown;
    if (id === 'json-to-yaml') return yaml.dump(parsed, { indent: 2 });
    if (id === 'json-to-toml') {
      const obj = Array.isArray(parsed) || typeof parsed !== 'object' || parsed === null ? { data: parsed } : parsed;
      return TOML.stringify(obj as Record<string, unknown>);
    }
    const shape = inferShapeFromValue(parsed, 'Root');
    return runJsonShapeTransform(shape, id);
  }

  // JSON Schema
  if (id.startsWith('json-schema-to-')) {
    const parsed = JSON.parse(input) as Record<string, unknown>;
    const shape = shapeFromJsonSchema(parsed, 'Root');
    return runJsonShapeTransform(shape, id);
  }

  // CSS
  if (id === 'css-to-js' || id === 'css-to-tailwind' || id === 'css-to-template-literal') {
    return runCssTransform(input, id);
  }

  // JavaScript
  if (id === 'js-to-json') {
    const val = parseJsLiteralToJsonValue(input);
    return JSON.stringify(val, null, 2);
  }
  if (id === 'js-to-ts') return convertJsToTs(input);

  // GraphQL
  if (id.startsWith('graphql-to-')) return runGraphqlTransform(input, id);

  // JSON-LD
  if (id.startsWith('jsonld-to-')) return runJsonLdTransform(input, id);

  // TypeScript
  if (id === 'ts-to-js') return stripTsToJs(input);
  if (id === 'ts-to-dts') return emitDtsFromTsOrFlow(input, false);
  if (id === 'ts-to-flow') {
    return `// @flow\n\n` + input
      .replace(/\binterface\s+(\w+)\s*\{/g, 'export type $1 = {')
      .replace(/;\s*(\n\})/g, ',$1')
      .replace(/\bunknown\b/g, 'any');
  }
  if (id === 'ts-to-json-schema') {
    const shape = parseTsInterfacesToShape(input);
    return runJsonShapeTransform(shape, 'json-to-json-schema');
  }
  if (id === 'ts-to-zod') {
    const shape = parseTsInterfacesToShape(input);
    return runJsonShapeTransform(shape, 'json-to-zod');
  }

  // Flow
  if (id === 'flow-to-js') return stripFlowToJs(input);
  if (id === 'flow-to-ts') {
    return input
      .replace(/^\/\/\s*@flow\s*\n?/m, '')
      .replace(/export\s+type\s+(\w+)\s*=\s*\{/g, 'export interface $1 {')
      .replace(/(\s)\+/g, '$1readonly ')
      .replace(/,(\s*\n)/g, ';$1');
  }
  if (id === 'flow-to-dts') return emitDtsFromTsOrFlow(input, true);

  // Others
  if (id === 'cadence-to-go') return convertCadenceToGo(input);
  if (id === 'markdown-to-html') return String(marked.parse(input, { async: false }));
  if (id === 'toml-to-json') return JSON.stringify(TOML.parse(input), null, 2);
  if (id === 'toml-to-yaml') return yaml.dump(TOML.parse(input), { indent: 2 });
  if (id === 'xml-to-json') return JSON.stringify(xmlToJsonObject(input), null, 2);
  if (id === 'yaml-to-json') return JSON.stringify(yaml.load(input), null, 2);
  if (id === 'yaml-to-toml') {
    const obj = yaml.load(input);
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
      throw new Error('TOML requires a top-level key/value mapping.');
    }
    return TOML.stringify(obj as Record<string, unknown>);
  }

  return '';
}
