import React from 'react';
import { ContextWindowLayout } from './ContextWindowLayout';
import { MainLayout } from './MainLayout';
import { useProductTour } from '@/hooks/useProductTour';
import { isContextWindow } from '@/lib/contextWindow/role';
import { isVSCodeRuntime } from '@/lib/desktop';
import { TrackerItemRequests } from '@/components/sourceBoard/trackerItemRequest';
import { AccountConsentPrompt } from '@/components/sections/machines/AccountConsentPrompt';
import { DesktopContextMenu } from '@/components/desktop/DesktopMenus';
import { useRuntimeAPIs } from '@/hooks/useRuntimeAPIs';

function TourGate() {
  const { Tour, hidden, close } = useProductTour();
  return Tour ? <Tour hidden={hidden} onClose={close} /> : null;
}

function MainWindow() {
  return <>
    <TrackerItemRequests />
    <AccountConsentPrompt />
    <MainLayout />
    {!isVSCodeRuntime() && <TourGate />}
  </>;
}

export const WindowLayout: React.FC = () => {
  const { desktopMenus } = useRuntimeAPIs();
  return <>
    {isContextWindow() ? <ContextWindowLayout /> : <MainWindow />}
    {desktopMenus && <DesktopContextMenu menus={desktopMenus} />}
  </>;
};
