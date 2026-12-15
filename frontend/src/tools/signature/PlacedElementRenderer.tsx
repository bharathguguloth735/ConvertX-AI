import React from 'react';
import { Check, GripHorizontal, X } from 'lucide-react';
import { PlacedElement } from './types';

export interface PlacedElementRendererProps {
  el: PlacedElement;
  zoom: number;
  isSelected: boolean;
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
  elements: PlacedElement[];
}

export const PlacedElementRenderer: React.FC<PlacedElementRendererProps> = ({
  el,
  zoom,
  isSelected,
  measureTextWidth,
  handleElementPointerDown,
  setSelectedElementId,
  setElements,
  pushHistory,
  elements,
}) => {
  const isText = el.type === 'text_edit' || el.type === 'text';

  // Dynamic auto-expanding width calculation so typed letters never get clipped
  const autoW = isText
    ? Math.max(
        el.width,
        el.orig_width || 0,
        measureTextWidth(
          el.text || '',
          el.font_size,
          !!el.is_bold,
          el.font_family || 'sans'
        )
      )
    : el.width;

  const autoH = isText
    ? Math.max(
        el.height,
        el.orig_height || 0,
        Math.ceil((el.font_size || 12) * 1.3)
      )
    : el.height;

  const fontFamilyCss =
    el.font_family === 'serif'
      ? '"Times New Roman", Times, Georgia, serif'
      : el.font_family === 'monospace'
      ? 'ui-monospace, "Courier New", monospace'
      : 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

  return (
    <div
      key={el.id}
      style={{
        position: 'absolute',
        left: `${el.x * zoom}px`,
        top: `${el.y * zoom}px`,
        width: `${autoW * zoom}px`,
        height: `${autoH * zoom}px`,
        zIndex: isSelected ? 40 : 25,
      }}
      onPointerDown={(e) => {
        if (isText && (e.target as HTMLElement).tagName === 'INPUT') {
          e.stopPropagation();
          setSelectedElementId(el.id);
          return;
        }
        handleElementPointerDown(e, el.id, 'drag');
      }}
      onClick={(e) => e.stopPropagation()}
      className={`group absolute cursor-move transition-shadow rounded-xs ${
        !isText ? 'touch-none' : ''
      } ${
        isSelected
          ? 'border border-blue-600 ring-2 ring-blue-500/30 shadow-xs'
          : 'hover:border hover:border-blue-400/70'
      } ${
        el.type === 'whiteout'
          ? 'bg-white border border-slate-300'
          : el.type === 'highlight'
          ? 'bg-yellow-300/40 border border-yellow-400/50'
          : ''
      }`}
    >
      {/* Clean Solid Whiteout Mask underneath edited text to completely cover original letters */}
      {(el.opaque || el.is_edit) && (
        <div
          style={{
            position: 'absolute',
            top: '-1px',
            left: '-1px',
            right: '-1px',
            bottom: '-1px',
            backgroundColor: '#ffffff',
          }}
          className="rounded-xs pointer-events-none z-0"
        />
      )}

      {/* Inline Word/Letter Real-Time Text Input (for both edits and new text) */}
      {isText && (
        <div className="relative z-10 w-full h-full flex items-center px-0.5">
          <input
            type="text"
            value={el.text ?? ''}
            autoFocus={isSelected}
            onChange={(e) => {
              const val = e.target.value;
              const nextW = Math.max(
                el.orig_width || 0,
                measureTextWidth(
                  val,
                  el.font_size,
                  !!el.is_bold,
                  el.font_family || 'sans'
                )
              );
              setElements((prev) =>
                prev.map((item) =>
                  item.id === el.id ? { ...item, text: val, width: nextW } : item
                )
              );
            }}
            onFocus={() => setSelectedElementId(el.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === 'Escape') {
                e.preventDefault();
                setSelectedElementId(null);
              }
            }}
            style={{
              fontSize: `${(el.font_size || 12) * zoom}px`,
              fontFamily: fontFamilyCss,
              fontWeight: el.is_bold ? 700 : 500,
              fontStyle: el.is_italic ? 'italic' : 'normal',
              color: el.color || '#000000',
              lineHeight: 1,
            }}
            className="relative z-10 w-full h-full bg-transparent border-none outline-none leading-none p-0 cursor-text select-text"
          />
        </div>
      )}

      {/* Element Content: Signature */}
      {el.type === 'signature' && el.data && (
        <img
          src={el.data}
          alt="Signature"
          className="w-full h-full object-contain pointer-events-none select-none"
        />
      )}

      {/* Element Content: Date Stamp */}
      {el.type === 'date' && (
        <div
          style={{
            fontSize: `${(el.font_size || 11) * zoom}px`,
            color: el.color || '#1e293b',
          }}
          className="w-full h-full flex items-center px-1 font-mono font-bold select-none bg-white"
        >
          {el.text}
        </div>
      )}

      {/* Element Content: Checkmark */}
      {el.type === 'checkbox' && (
        <div
          onClick={(e) => {
            e.stopPropagation();
            setElements((prev) =>
              prev.map((item) =>
                item.id === el.id ? { ...item, checked: !item.checked } : item
              )
            );
          }}
          className="w-full h-full flex items-center justify-center cursor-pointer border border-slate-700 bg-white rounded-xs shadow-2xs"
        >
          {el.checked && (
            <Check
              style={{ strokeWidth: 3.5 }}
              className="w-full h-full text-emerald-600 p-0.5"
            />
          )}
        </div>
      )}

      {/* Element Content: Cross Mark */}
      {el.type === 'cross' && (
        <div className="w-full h-full flex items-center justify-center border border-slate-700 bg-white rounded-xs shadow-2xs">
          <X
            style={{ strokeWidth: 3.5 }}
            className="w-full h-full text-rose-600 p-0.5"
          />
        </div>
      )}

      {/* Element Content: Whiteout Block label */}
      {el.type === 'whiteout' && isSelected && (
        <div className="absolute inset-0 flex items-center justify-center text-[10px] font-mono text-slate-400 select-none pointer-events-none">
          Whiteout
        </div>
      )}

      {/* Selection Chrome: Corner Handles & Quick Delete button */}
      {isSelected && (
        <>
          {/* Corner dots */}
          <div className="absolute -top-1 -left-1 w-2 h-2 bg-white border border-blue-600 rounded-2xs pointer-events-none z-30" />
          <div className="absolute -top-1 -right-1 w-2 h-2 bg-white border border-blue-600 rounded-2xs pointer-events-none z-30" />
          <div className="absolute -bottom-1 -left-1 w-2 h-2 bg-white border border-blue-600 rounded-2xs pointer-events-none z-30" />
          <div className="absolute -bottom-1 -right-1 w-2 h-2 bg-white border border-blue-600 rounded-2xs pointer-events-none z-30" />

          {/* Drag handle on top left for touch and text-box dragging */}
          <div
            onPointerDown={(e) => handleElementPointerDown(e, el.id, 'drag')}
            className="absolute -top-3.5 left-0 px-1.5 h-3.5 bg-blue-600 text-white rounded-t-md flex items-center justify-center cursor-move touch-none shadow-xs z-40"
            title="Drag to move"
          >
            <GripHorizontal className="w-3 h-3" />
          </div>

          {/* Delete button on top right */}
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              pushHistory(elements.filter((item) => item.id !== el.id));
              setSelectedElementId(null);
            }}
            className="absolute -top-2.5 -right-2.5 w-5 h-5 bg-rose-600 hover:bg-rose-700 text-white rounded-full flex items-center justify-center shadow-xs cursor-pointer transition z-40"
            title={el.is_edit ? 'Undo word edit' : 'Delete element'}
          >
            <X className="w-3 h-3" />
          </button>

          {/* Resize Corner Handle on bottom right (only for annotations) */}
          {!el.is_edit && (
            <div
              onPointerDown={(e) => handleElementPointerDown(e, el.id, 'resize')}
              className="absolute -bottom-1.5 -right-1.5 w-4 h-4 sm:w-3.5 sm:h-3.5 bg-blue-600 border border-white rounded-2xs cursor-nwse-resize touch-none shadow-xs z-35"
              title="Drag to resize"
            />
          )}
        </>
      )}
    </div>
  );
};

export default PlacedElementRenderer;
