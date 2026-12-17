export interface Fix { t: number; lat: number; lon: number } // t = epoch ms
export interface Span { start: number; end: number }
export interface Timeline { format: "android" | "ios"; fixes: Fix[]; flights: Span[] }
