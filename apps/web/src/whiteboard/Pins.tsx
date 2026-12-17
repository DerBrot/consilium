import { Handle, Position } from "@xyflow/react";

/** Connection pins: drag from the right pin to another item, or drop onto a left pin. */
export function Pins() {
  return (
    <>
      <Handle type="target" position={Position.Left} className="pin pin--in" />
      <Handle type="source" position={Position.Right} className="pin pin--out" />
    </>
  );
}
