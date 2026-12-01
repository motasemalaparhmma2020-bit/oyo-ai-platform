import weddingCardImg from './images/prod_wedding_card_1795642472128.jpg';
import weddingBagImg from './images/prod_wedding_bag_1795642472559.jpg';
import fabricCanvasBagImg from './images/prod_fabric_canvas_bag_1795642472867.jpg';
import fabricNonwovenBagImg from './images/prod_fabric_nonwoven_bag_1795642473369.jpg';
import fabricDrawstringBagImg from './images/prod_fabric_drawstring_bag_1795642473282.jpg';
import plasticCustomBagImg from './images/prod_plastic_custom_bag_1795642473845.jpg';
import cottonTshirtImg from './images/prod_cotton_tshirt_1795642475137.jpg';
import ceramicMugImg from './images/prod_ceramic_mug_1795642475181.jpg';
import vinylStickerImg from './images/prod_vinyl_sticker_1795642475507.jpg';
import businessCardImg from './images/prod_business_card_1795642476316.jpg';
import invoiceBookImg from './images/prod_invoice_book_1795642476792.jpg';
import ledBillboardImg from './images/prod_led_billboard_1795642506203.jpg';

const CLIENT_ASSET_MAP: Record<string, string> = {
  '/src/assets/images/prod_wedding_card_1795642472128.jpg': weddingCardImg,
  '/src/assets/images/prod_wedding_bag_1795642472559.jpg': weddingBagImg,
  '/src/assets/images/prod_fabric_canvas_bag_1795642472867.jpg': fabricCanvasBagImg,
  '/src/assets/images/prod_fabric_nonwoven_bag_1795642473369.jpg': fabricNonwovenBagImg,
  '/src/assets/images/prod_fabric_drawstring_bag_1795642473282.jpg': fabricDrawstringBagImg,
  '/src/assets/images/prod_plastic_custom_bag_1795642473845.jpg': plasticCustomBagImg,
  '/src/assets/images/prod_cotton_tshirt_1795642475137.jpg': cottonTshirtImg,
  '/src/assets/images/prod_ceramic_mug_1795642475181.jpg': ceramicMugImg,
  '/src/assets/images/prod_vinyl_sticker_1795642475507.jpg': vinylStickerImg,
  '/src/assets/images/prod_business_card_1795642476316.jpg': businessCardImg,
  '/src/assets/images/prod_invoice_book_1795642476792.jpg': invoiceBookImg,
  '/src/assets/images/prod_led_billboard_1795642506203.jpg': ledBillboardImg,
};

export function resolveClientProductImageUrl(url?: string | null): string | undefined {
  if (!url) return undefined;
  return CLIENT_ASSET_MAP[url] ?? url;
}
