import { redirect } from "next/navigation";
import { ROUTES } from "@/constants/config.constant";

export default function PostsPage() {
  redirect(ROUTES.HOME);
}
