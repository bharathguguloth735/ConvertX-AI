import React from 'react';
import { TextSpan, PlacedElement, PagePreview, ActiveToolMode } from './types';
import { PlacedElementRenderer } from './PlacedElementRenderer';

export interface DocumentCanvasProps {
  pageContainerRef: React.RefObject<HTMLDivElement | null>;
  handleCanvasClick: (e: React.MouseEvent<HTMLDivElement>) => void;
  pageWidth: number;
  pageHeight: number;
  zoom: number;
  activePagePreview: PagePreview | undefined;
  currentPage: number;
  activeDetectedItems: TextSpan[];
  editedSpanIds: Set<string>;
  findQuery: string;
  activeTool: ActiveToolMode;
  handleEditItem: (item: TextSpan, isWord?: boolean) => void;
  granularity: 'word' | 'line';
  elements: PlacedElement[];
  selectedElementId: string | null;
  measureTextWidth: (
    text: string,
    fontSize?: number,
    isBold?: boolean,
    fontFamily?: string
  ) => number;
  handleElementPointerDown: (
    e: React.PointerEvent,
    elId: string,
    action?: 'drag' | 'resize'
  ) => void;
  setSelectedElementId: (id: string | null) => void;
  setElements: React.Dispatch<React.SetStateAction<PlacedElement[]>>;
  pushHistory: (newElements: PlacedElement[]) => void;
}

export const DocumentCanvas: React.FC<DocumentCanvasProps> = ({
  pageContainerRef,
  handleCanvasClick,
  pageWidth,
  pageHeight,
  zoom,
  activePagePreview,
  currentPage,
  activeDetectedItems,
  editedSpanIds,
  findQuery,
  activeTool,
  handleEditItem,
  granularity,
  elements,
  selectedElementId,
  measureTextWidth,
  handleElementPointerDown,
  setSelectedElementId,
  setElements,
  pushHistory,
}) => {
  return (
    <div
      ref={pageContainerRef}
      onClick={handleCanvasClick}
      className="relative bg-white shadow-2xl rounded-lg overflow-hidden select-none border border-slate-300 transition-all cursor-default"
      style={{
        width: `${pageWidth * zoom}px`,
        height: `${pageHeight * zoom}px`,
      }}
    >
      {/* Base High-Resolution Rendered PDF Page */}
      {activePagePreview && (
        <img
          src={activePagePreview.image_data}
          alt={`Page ${currentPage}`}
          className="w-full h-full pointer-events-none object-contain select-none"
          draggable={false}
        />
      )}

      {/* ══════════════════════════════════════════════════════════════════
          SEJDA / ILOVEPDF REAL-TIME DETECTED TEXT LAYER (Words / Lines)
      ══════════════════════════════════════════════════════════════════ */}
      {activeDetectedItems.map((item) => {
        const isBeingEdited = editedSpanIds.has(item.id);
        if (isBeingEdited) return null;

        const isFindMatch =
          !!findQuery.trim() &&
          item.text.toLowerCase().includes(findQuery.toLowerCase());

        return (
          <div
            key={item.id}
            onClick={(e) => {
              if (activeTool !== 'edit_text' && !isFindMatch) return;
              e.stopPropagation();
              handleEditItem(item, granularity === 'word');
            }}
            style={{
              position: 'absolute',
              left: `${item.x * zoom}px`,
              top: `${item.y * zoom}px`,
              width: `${item.width * zoom}px`,
              height: `${item.height * zoom}px`,
              pointerEvents: activeTool === 'edit_text' || isFindMatch ? 'auto' : 'none',
            }}
            className={`group absolute cursor-text rounded-xs transition-colors ${
              isFindMatch
                ? 'ring-2 ring-amber-400 bg-amber-300/40 z-20'
                : activeTool === 'edit_text'
                ? 'hover:bg-blue-500/10 hover:ring-1 hover:ring-blue-500/80 z-15'
                : ''
            }`}
            title={activeTool === 'edit_text' ? `Click to edit: "${item.text}"` : undefined}
          />
        );
      })}

      {/* ══════════════════════════════════════════════════════════════════
          PLACED & EDITED ELEMENTS LAYER
      ══════════════════════════════════════════════════════════════════ */}
      {elements
        .filter((el) => el.page === currentPage)
        .map((el) => (
          <PlacedElementRenderer
            key={el.id}
            el={el}
            zoom={zoom}
            isSelected={selectedElementId === el.id}
            measureTextWidth={measureTextWidth}
            handleElementPointerDown={handleElementPointerDown}
            setSelectedElementId={setSelectedElementId}
            setElements={setElements}
            pushHistory={pushHistory}
            elements={elements}
          />
        ))}
    </div>
  );
};

export default DocumentCanvas;
