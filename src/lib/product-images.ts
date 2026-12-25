export const PRODUCT_IMAGE_MAP: Record<string, string> = {
  "CL-KBD-001": "/images/prod-keyboard.jpg",
  "CL-MON-002": "/images/prod-monitor.jpg",
  "CL-AUD-003": "/images/prod-headphones.jpg",
  "CL-MOU-004": "/images/prod-mouse.jpg",
  "CL-DOC-005": "/images/prod-dock.jpg",
  "CL-SUB-006": "/images/hero-setup.jpg",
};

export function getProductImage(sku: string): string {
  return PRODUCT_IMAGE_MAP[sku] ?? "/images/hero-setup.jpg";
}
