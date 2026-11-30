import type { Metadata } from "next";
import { ManagerApp } from "@/components/manager/manager-app";
import { getDictionary, getLocale } from "@/i18n/get-dictionary";
import { getCareerWorld } from "@/lib/world";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getDictionary()).nav.managerCareer };
}

export default async function ManagerCareerPage() {
  const [dict, locale, world] = await Promise.all([getDictionary(), getLocale(), getCareerWorld()]);
  return <ManagerApp world={world} t={dict.manager} c={dict.career} locale={locale} />;
}
