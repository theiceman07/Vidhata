import { SOCIAL_CARD_SIZE, socialCard } from "@/lib/social-card";

export const alt = "Vidhataa. Draft and review contracts for Indian startups and MSMEs.";
export const size = SOCIAL_CARD_SIZE;
export const contentType = "image/png";

export default function Image() {
  return socialCard();
}
