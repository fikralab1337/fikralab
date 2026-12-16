import type { DevToolEntry, TransformId } from '../core/developerCatalog';
import { DeveloperTransformWorkbench } from './DeveloperTransformWorkbench';
import { renderWorkbenchPartA } from './DeveloperWorkbenchesA';
import { renderWorkbenchPartB } from './DeveloperWorkbenchesB';

export interface DevWorkbenchProps {
  sharedInput?: string;
  onSharedInputChange?: (value: string) => void;
  launchSeed?: { token: number; value: string } | null;
}

interface DeveloperWorkbenchRouterProps {
  tool: DevToolEntry;
  activeTransformId: TransformId;
  onSelectTransform: (id: TransformId) => void;
  sharedInput: string;
  onSharedInputChange: (value: string) => void;
  launchSeed: { token: number; value: string } | null;
}

export function DeveloperWorkbenchRouter({
  tool,
  activeTransformId,
  onSelectTransform,
  sharedInput,
  onSharedInputChange,
  launchSeed,
}: DeveloperWorkbenchRouterProps) {
  if (tool.id === 'code-transforms') {
    return (
      <DeveloperTransformWorkbench
        activeTransformId={activeTransformId}
        onSelectTransform={onSelectTransform}
        launchSeed={launchSeed}
      />
    );
  }

  if (tool.id === 'json-to-xml') {
    return (
      <DeveloperTransformWorkbench
        activeTransformId="xml-to-json"
        onSelectTransform={onSelectTransform}
        presetOnly
        isJsonToXmlMode
        launchSeed={launchSeed}
      />
    );
  }

  if (tool.transformPresetId) {
    return (
      <DeveloperTransformWorkbench
        activeTransformId={tool.transformPresetId}
        onSelectTransform={onSelectTransform}
        presetOnly
        launchSeed={launchSeed}
      />
    );
  }

  const sharedProps: DevWorkbenchProps = {
    sharedInput,
    onSharedInputChange,
    launchSeed,
  };

  const partA = renderWorkbenchPartA(tool.id, sharedProps);
  if (partA) return partA;

  const partB = renderWorkbenchPartB(tool.id, sharedProps);
  if (partB) return partB;

  return null;
}
