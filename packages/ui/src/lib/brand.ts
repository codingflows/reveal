export const PRODUCT_NAME = 'Reveal';
export const DEFAULT_PWA_INSTALL_NAME = `${PRODUCT_NAME} - AI Coding Assistant`;

export const OPENCHAMBER_TOOL_NAMES: [string, string][] = [
  ['openchamber', PRODUCT_NAME],
  ['openchamber_schedule', `${PRODUCT_NAME} Schedule`],
  ['openchamber_web', `${PRODUCT_NAME} Web`],
  ['openchamber_memory', `${PRODUCT_NAME} Memory`],
  ['openchamber_knowledge', `${PRODUCT_NAME} Knowledge`],
  ['openchamber_notify', `${PRODUCT_NAME} Notify`],
  ['openchamber_usage', `${PRODUCT_NAME} Usage`],
  ['openchamber_render', `${PRODUCT_NAME} Render`],
  ['openchamber_image', `${PRODUCT_NAME} Image`],
  ['openchamber_secret', `${PRODUCT_NAME} Secret`],
  ['openchamber_workflow', `${PRODUCT_NAME} Workflow`],
  ['openchamber_terminal', `${PRODUCT_NAME} Terminal`],
  ['openchamber_actions', `${PRODUCT_NAME} Project Actions`],
];

export function productMessage(template: string): string {
  if (!template.includes('OpenChamber')) return template;
  return template
    .replaceAll(/\b([Aa])n OpenChamber\b/g, '$1 ' + PRODUCT_NAME)
    .replaceAll('OpenChamber를', PRODUCT_NAME + '을')
    .replaceAll('OpenChamber가', PRODUCT_NAME + '이')
    .replaceAll('OpenChamber는', PRODUCT_NAME + '은')
    .replaceAll('OpenChamber와', PRODUCT_NAME + '과')
    .replaceAll('OpenChamber', PRODUCT_NAME);
}
