/**
 * Utilidades para el procesamiento de nodos y respuestas de Figma
 */

/**
 * Convierte un color RGBA a formato hexadecimal.
 * @param color - El color en formato RGBA con valores entre 0 y 1
 * @returns El color en formato hexadecimal (#RRGGBBAA)
 */
export function rgbaToHex(color: any): string {
  const r = Math.round(color.r * 255);
  const g = Math.round(color.g * 255);
  const b = Math.round(color.b * 255);
  const a = Math.round(color.a * 255);

  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}${a === 255 ? '' : a.toString(16).padStart(2, '0')}`;
}

/**
 * Filtra un nodo de Figma para reducir su complejidad y tamaño.
 * Convierte colores a formato hexadecimal y elimina datos innecesarios.
 * @param node - El nodo de Figma a filtrar
 * @returns El nodo filtrado o null si debe ser ignorado
 */
export function filterFigmaNode(node: any) {
  // Skip VECTOR type nodes
  if (node.type === "VECTOR") {
    return null;
  }

  const filtered: any = {
    id: node.id,
    name: node.name,
    type: node.type,
  };

  if (node.fills && node.fills.length > 0) {
    filtered.fills = node.fills.map((fill: any) => {
      const processedFill = { ...fill };

      // Remove boundVariables and imageRef
      delete processedFill.boundVariables;
      delete processedFill.imageRef;

      // Process gradientStops if present
      if (processedFill.gradientStops) {
        processedFill.gradientStops = processedFill.gradientStops.map((stop: any) => {
          const processedStop = { ...stop };
          // Convert color to hex if present
          if (processedStop.color) {
            processedStop.color = rgbaToHex(processedStop.color);
          }
          // Remove boundVariables
          delete processedStop.boundVariables;
          return processedStop;
        });
      }

      // Convert solid fill colors to hex
      if (processedFill.color) {
        processedFill.color = rgbaToHex(processedFill.color);
      }

      return processedFill;
    });
  }

  if (node.strokes && node.strokes.length > 0) {
    filtered.strokes = node.strokes.map((stroke: any) => {
      const processedStroke = { ...stroke };
      // Remove boundVariables
      delete processedStroke.boundVariables;
      // Convert color to hex if present
      if (processedStroke.color) {
        processedStroke.color = rgbaToHex(processedStroke.color);
      }
      return processedStroke;
    });
  }

  if (node.cornerRadius !== undefined) {
    filtered.cornerRadius = node.cornerRadius;
  }

  if (node.absoluteBoundingBox) {
    filtered.absoluteBoundingBox = node.absoluteBoundingBox;
  }

  if (node.localPosition) {
    filtered.localPosition = node.localPosition;
  }

  // Include visibility/layout fields only when non-default
  if (node.visible === false) {
    filtered.visible = false;
  }
  if (node.opacity !== undefined && node.opacity < 1) {
    filtered.opacity = node.opacity;
  }
  if (node.layoutMode && node.layoutMode !== "NONE") {
    filtered.layoutMode = node.layoutMode;
  }
  if (node.clipsContent === true) {
    filtered.clipsContent = true;
  }

  if (node.characters) {
    filtered.characters = node.characters;
  }

  if (node.style) {
    filtered.style = {
      fontFamily: node.style.fontFamily,
      fontStyle: node.style.fontStyle,
      fontWeight: node.style.fontWeight,
      fontSize: node.style.fontSize,
      textAlignHorizontal: node.style.textAlignHorizontal,
      letterSpacing: node.style.letterSpacing,
      lineHeightPx: node.style.lineHeightPx
    };
  }

  if (node.children) {
    filtered.children = node.children
      .map((child: any) => filterFigmaNode(child))
      .filter((child: any) => child !== null); // Remove null children (VECTOR nodes)
  }

  return filtered;
}

export function summarizeFigmaNode(node: any, currentDepth: number = 0, maxDepth: number = Infinity): string {
  if (node.type === "VECTOR") {
    return "";
  }

  const indent = "  ".repeat(currentDepth);
  const props: string[] = [];

  // Dimensions
  if (node.absoluteBoundingBox) {
    const bb = node.absoluteBoundingBox;
    props.push(`${Math.round(bb.width)}×${Math.round(bb.height)}`);
  }

  // Hidden
  if (node.visible === false || node.opacity === 0) {
    props.push("HIDDEN");
  }

  // Primary fill
  if (node.fills && Array.isArray(node.fills)) {
    const fill = node.fills.find((f: any) => f.visible !== false);
    if (fill) {
      if (fill.type === "IMAGE") {
        props.push("IMAGE");
      } else if (fill.type && fill.type.startsWith("GRADIENT")) {
        props.push("gradient");
      } else if (fill.color) {
        props.push(`bg:${rgbaToHex(fill.color)}`);
      }
    }
  }

  // Primary stroke
  if (node.strokes && Array.isArray(node.strokes)) {
    const stroke = node.strokes.find((s: any) => s.visible !== false && s.color);
    if (stroke) {
      props.push(`stroke:${rgbaToHex(stroke.color)}`);
    }
  }

  // Corner radius
  if (node.cornerRadius !== undefined) {
    props.push(`r:${node.cornerRadius}`);
  }

  // Text info
  if (node.type === "TEXT") {
    const textParts: string[] = [];
    if (node.characters) {
      let text = node.characters.replace(/\n/g, " ");
      if (text.length > 30) {
        text = text.substring(0, 30) + "...";
      }
      textParts.push(`"${text}"`);
    }
    if (node.style) {
      textParts.push(`${node.style.fontFamily}-${node.style.fontSize}`);
    }
    if (node.fills && Array.isArray(node.fills)) {
      const textFill = node.fills.find((f: any) => f.visible !== false && f.color);
      if (textFill) {
        textParts.push(rgbaToHex(textFill.color));
      }
    }
    if (textParts.length > 0) {
      props.push(textParts.join(" "));
    }
  }

  // Auto-layout
  if (node.layoutMode && node.layoutMode !== "NONE") {
    props.push(`auto:${node.layoutMode === "HORIZONTAL" ? "H" : "V"}`);
  }

  const propsStr = props.filter(Boolean).join(" ");
  let result = `${indent}"${node.name}" (${node.id}) ${node.type} ${propsStr}\n`;

  // Children
  if (node.children && Array.isArray(node.children)) {
    if (currentDepth < maxDepth) {
      for (const child of node.children) {
        result += summarizeFigmaNode(child, currentDepth + 1, maxDepth);
      }
    } else if (node.children.length > 0) {
      result += `${indent}  ...${node.children.length} children\n`;
    }
  }

  return result;
}

/**
 * Convert global coordinates to local coordinates relative to a parent
 */
export function globalToLocal(
  globalX: number,
  globalY: number,
  parentGlobalX: number = 0,
  parentGlobalY: number = 0
): { x: number; y: number } {
  return {
    x: globalX - parentGlobalX,
    y: globalY - parentGlobalY
  };
}

/**
 * Convert local coordinates to global coordinates
 */
export function localToGlobal(
  localX: number,
  localY: number,
  parentGlobalX: number = 0,
  parentGlobalY: number = 0
): { x: number; y: number } {
  return {
    x: localX + parentGlobalX,
    y: localY + parentGlobalY
  };
}

/**
 * Procesa un nodo de respuesta de Figma para propósitos de logging.
 * @param result - El resultado a procesar
 * @returns El resultado original sin modificaciones
 */
export function processFigmaNodeResponse(result: unknown): any {
  if (!result || typeof result !== "object") {
    return result;
  }

  // Check if this looks like a node response
  const resultObj = result as Record<string, unknown>;
  if ("id" in resultObj && typeof resultObj.id === "string") {
    // It appears to be a node response, log the details
    console.info(
      `Processed Figma node: ${resultObj.name || "Unknown"} (ID: ${resultObj.id})`
    );

    if ("x" in resultObj && "y" in resultObj) {
      console.debug(`Node position: (${resultObj.x}, ${resultObj.y})`);
    }

    if ("width" in resultObj && "height" in resultObj) {
      console.debug(`Node dimensions: ${resultObj.width}×${resultObj.height}`);
    }
  }

  return result;
}