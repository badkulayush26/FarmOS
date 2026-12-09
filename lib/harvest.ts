export const cropStages = {
  sown: 'Sown',
  emerged: 'Emerged',
  vegetative: 'Vegetative',
  flowering: 'Flowering',
  maturing: 'Maturing',
  ready_to_harvest: 'Ready to harvest',
  harvested: 'Harvested',
} as const;

export type CropStage = keyof typeof cropStages;
export type HarvestUnit = 'kg' | 'quintal';

export type HarvestFieldCrop = {
  id: string;
  crop: string;
  crop_stage: CropStage | null;
  field: { name: string; farm_id: string };
};

export type HarvestLot = {
  id: string;
  lot_code: string;
  crop: string;
  harvest_date: string;
  quantity: number;
  moisture_percent: number | null;
  warehouse: { name: string };
  field_season: { field: { name: string }; season: { name: string } };
  item: { unit: HarvestUnit; balance: { quantity: number } };
};

export type HarvestSale = {
  id: string;
  lot_id: string;
  buyer: string;
  sold_on: string;
  quantity: number;
  amount: number;
  received: number;
  due: number;
};

export type HarvestWarehouse = { id: string; name: string; farm_id: string | null };
