import { z } from 'zod';
import type { GameSettings, RulePreset } from './types.ts';

export const DEFAULT_GAME_SETTINGS: GameSettings = {
  startingBudget: 20,
  blueStartingBudget: null,
  redStartingBudget: null,
  currencySymbol: 'CR',
  minBidIncrement: 1,
  startingPriceMode: 'zero',
  fixedStartingPrice: 1,
  turnRule: 'alternating',
  firstTurnPolicy: 'alternate_each_round',
  passRule: 'instant_award',
  unsoldHandling: 'skip',
  characterLimit: null,
  maxRosterSize: 5,
  equalSquadMode: true,
  roundTimerSeconds: null,
  winnerRule: 'roster_comparison',
  quickBidSteps: [1, 2, 5],
};

export const RULE_PRESETS: RulePreset[] = [
  {
    id: 'htalks-classic',
    name: 'Klasik Arena (5v5)',
    description: '20 CR bütçe, sıralı teklif, pas geçince anında satış, eşit 5v5 kadro.',
    settings: {
      startingBudget: 20,
      blueStartingBudget: null,
      redStartingBudget: null,
      currencySymbol: 'CR',
      minBidIncrement: 1,
      startingPriceMode: 'zero',
      turnRule: 'alternating',
      firstTurnPolicy: 'alternate_each_round',
      passRule: 'instant_award',
      unsoldHandling: 'skip',
      characterLimit: null,
      maxRosterSize: 5,
      equalSquadMode: true,
      roundTimerSeconds: null,
      winnerRule: 'roster_comparison',
      quickBidSteps: [1, 2, 5],
    },
  },
  {
    id: 'fast-blitz',
    name: 'Hızlı Açık Artırma (5v5)',
    description: '20 saniyelik tur sayacı, serbest teklif hızı ve 5v5 seri kapışma.',
    settings: {
      startingBudget: 25,
      blueStartingBudget: null,
      redStartingBudget: null,
      currencySymbol: 'CR',
      minBidIncrement: 1,
      startingPriceMode: 'zero',
      turnRule: 'free',
      firstTurnPolicy: 'alternate_each_round',
      passRule: 'instant_award',
      unsoldHandling: 'skip',
      characterLimit: 10,
      maxRosterSize: 5,
      equalSquadMode: true,
      roundTimerSeconds: 20,
      winnerRule: 'roster_comparison',
      quickBidSteps: [1, 3, 5],
    },
  },
  {
    id: 'moderator-hammer',
    name: 'Sunucu Çekici (Manuel Onay)',
    description: 'Taban değerli açılış, pas sonrası yönetici onayı ve 100 CR yüksek bütçe.',
    settings: {
      startingBudget: 100,
      blueStartingBudget: null,
      redStartingBudget: null,
      currencySymbol: 'CR',
      minBidIncrement: 2,
      startingPriceMode: 'character_base',
      turnRule: 'alternating',
      firstTurnPolicy: 'higher_budget_first',
      passRule: 'manual_hammer',
      unsoldHandling: 'skip',
      maxRosterSize: 5,
      equalSquadMode: true,
      roundTimerSeconds: null,
      winnerRule: 'roster_comparison',
      quickBidSteps: [2, 5, 10],
    },
  },
];

export const teamIdSchema = z.enum(['blue', 'red']);

export const gameSettingsSchema = z.object({
  startingBudget: z.number().int().min(1).max(100000),
  blueStartingBudget: z.number().int().min(1).max(100000).nullable(),
  redStartingBudget: z.number().int().min(1).max(100000).nullable(),
  currencySymbol: z.enum(['CR', 'P', '$', '₺', '€', 'M$']),
  minBidIncrement: z.number().int().min(1).max(1000),
  startingPriceMode: z.enum(['zero', 'character_base', 'fixed']),
  fixedStartingPrice: z.number().int().min(1).max(10000),
  turnRule: z.enum(['alternating', 'free']),
  firstTurnPolicy: z.enum([
    'alternate_each_round',
    'always_blue',
    'always_red',
    'higher_budget_first',
  ]),
  passRule: z.enum(['instant_award', 'manual_hammer']),
  unsoldHandling: z.enum(['skip', 'award_free_turn']),
  characterLimit: z.number().int().min(1).max(200).nullable(),
  maxRosterSize: z.number().int().min(1).max(100).nullable(),
  equalSquadMode: z.boolean(),
  roundTimerSeconds: z.number().int().min(5).max(300).nullable(),
  winnerRule: z.enum([
    'roster_comparison',
    'most_characters',
    'highest_remaining_budget',
    'highest_spend',
  ]),
  quickBidSteps: z.tuple([
    z.number().int().min(1).max(1000),
    z.number().int().min(1).max(1000),
    z.number().int().min(1).max(1000),
  ]),
});

export const partialGameSettingsSchema = gameSettingsSchema.partial();

export const createCategorySchema = z.object({
  name: z.string().trim().min(2, 'Kategori adı en az 2 karakter olmalı').max(60),
  description: z.string().trim().max(240).default(''),
  accentColor: z
    .string()
    .trim()
    .regex(/^#[0-9A-Fa-f]{6}$/, 'Geçerli bir hex renk kodu girin (#RRGGBB)')
    .default('#F5C542'),
  icon: z.string().trim().min(1).max(16).default('⚔️'),
});

export const updateCategorySchema = createCategorySchema.partial();

const safeImageUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine(
    (val) =>
      val === '' ||
      val.startsWith('/api/') ||
      val.startsWith('/uploads/') ||
      val.startsWith('https://') ||
      val.startsWith('http://'),
    'Görsel adresi http://, https:// veya yüklenmiş yerel yol olmalıdır'
  );

export const createCharacterSchema = z.object({
  categoryId: z.string().trim().min(1, 'Kategori seçimi zorunludur'),
  name: z.string().trim().min(1, 'Karakter adı zorunludur').max(80),
  description: z.string().trim().max(320).default(''),
  imageUrl: safeImageUrlSchema.default(''),
  basePrice: z.number().int().min(0).max(10000).nullable().default(null),
});

export const updateCharacterSchema = createCharacterSchema.partial();

export const createRoomSchema = z.object({
  categoryId: z.string().trim().min(1, 'Kategori seçimi zorunludur'),
  mode: z.enum(['local', 'online']).default('local'),
  hostRole: z.enum(['blue', 'host']).default('blue'),
  blueName: z.string().trim().min(1).max(32).default('Mavi Takım'),
  redName: z.string().trim().min(1).max(32).default('Kırmızı Takım'),
  scenarioTitle: z.string().trim().max(120).optional(),
  scenarioDescription: z.string().trim().max(260).optional(),
  settings: partialGameSettingsSchema.optional(),
});

export const joinRoomSchema = z.object({
  roomCode: z.string().trim().min(4).max(12),
  playerName: z.string().trim().min(1, 'Oyuncu adı zorunludur').max(32),
  preferredRole: z.enum(['blue', 'red', 'host', 'spectator']).optional(),
  playerToken: z.string().trim().optional(),
});

export const placeBidSchema = z.object({
  roomCode: z.string().trim().min(4).max(12),
  team: teamIdSchema,
  amount: z.number().int().min(0, 'Teklif tutarı negatif olamaz'),
});

export const passTurnSchema = z.object({
  roomCode: z.string().trim().min(4).max(12),
  team: teamIdSchema,
});

export const updatePlayerNamesSchema = z.object({
  roomCode: z.string().trim().min(4).max(12),
  blueName: z.string().trim().min(1).max(32).optional(),
  redName: z.string().trim().min(1).max(32).optional(),
});

export const declareWinnerSchema = z.object({
  roomCode: z.string().trim().min(4).max(12),
  winner: z.enum(['blue', 'red', 'draw']),
  reason: z.string().trim().max(160).optional(),
});

export const createReportSchema = z.object({
  targetType: z.enum(['category', 'character', 'room', 'other']),
  targetName: z.string().trim().min(1, 'Bildirilen öğe adı zorunludur').max(80),
  reason: z.string().trim().min(3, 'Bildirim gerekçesi en az 3 karakter olmalı').max(100),
  details: z.string().trim().max(500).default(''),
});

export function formatZodError(error: z.ZodError): string {
  const first = error.issues[0];
  if (!first) return 'Geçersiz veri gönderildi';
  const path = first.path.length > 0 ? `${first.path.join('.')}: ` : '';
  return `${path}${first.message}`;
}
