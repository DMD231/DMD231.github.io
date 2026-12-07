import type { Category } from './parts';
import { getLiveImage } from './live';

/** Резервные фото по категориям. */
export const categoryImage: Record<Category, { src: string; pos: string; alt: string }> = {
  frame: { src: '/images/build-5.jpg', pos: '50% 40%', alt: 'Рама квадрокоптера' },
  props: { src: '/images/build-5.jpg', pos: '50% 72%', alt: 'Пропеллеры' },
  motor: { src: '/images/parts/motor-2207.jpg', pos: '50% 50%', alt: 'Бесколлекторный мотор' },
  stack: { src: '/images/electronics.jpg', pos: '50% 45%', alt: 'Стек полетного контроллера' },
  fc: { src: '/images/electronics.jpg', pos: '50% 70%', alt: 'Полетный контроллер' },
  esc: { src: '/images/electronics.jpg', pos: '25% 60%', alt: 'Регуляторы оборотов' },
  camera: { src: '/images/dji.jpg', pos: '50% 38%', alt: 'Камера для съемки' },
  goggles: { src: '/images/dji.jpg', pos: '50% 68%', alt: 'FPV-очки и видеолиния' },
  vtx: { src: '/images/parts/vtx-maten-25.jpg', pos: '50% 50%', alt: 'Видеопередатчик' },
  rx: { src: '/images/hero-drone.jpg', pos: '50% 58%', alt: 'Приемник радиолинка' },
  antenna: { src: '/images/hero-drone.jpg', pos: '82% 45%', alt: 'Антенны 5.8 ГГц' },
  battery: { src: '/images/parts/bat-6s-1100.jpg', pos: '50% 50%', alt: 'Аккумулятор LiPo' },
  gps: { src: '/images/workshop.jpg', pos: '50% 22%', alt: 'GPS-модуль' },
  radio: { src: '/images/workshop.jpg', pos: '50% 72%', alt: 'Пульт управления' },
};

/** Фото: свежее из магазина, затем точное, затем резерв. */
export function resolveImage(p: { id?: string; image?: string; category: Category }): { src: string; pos: string } {
  const live = p.id ? getLiveImage(p.id) : undefined;
  if (live) return { src: live, pos: '50% 50%' };
  if (p.image) return { src: p.image, pos: '50% 50%' };
  const c = categoryImage[p.category];
  return { src: c.src, pos: c.pos };
}

/** Фото готового дрона: свежее из магазина или снимок производителя. */
export function resolveReadyImage(d: { id?: string; image: string }): { src: string; live: boolean } {
  const live = d.id ? getLiveImage(d.id) : undefined;
  return { src: live ?? d.image, live: Boolean(live) };
}
