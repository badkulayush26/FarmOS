export const cropGuidance = {
  document_changes: {
    label: 'Track changes',
    detail: 'Record where the symptoms appear and whether they are spreading. Take dated photos from the same spots so the reviewer can compare them.',
  },
  gather_details: {
    label: 'Gather more details',
    detail: 'Record the crop stage, when symptoms started, and whether nearby plants show the same signs. Share the details with your crop reviewer.',
  },
  request_field_visit: {
    label: 'Arrange a field visit',
    detail: 'Ask a qualified local crop adviser to inspect affected plants in the field. Share the observation date, location within the field, and photos if available.',
  },
} as const;

export type CropGuidance = keyof typeof cropGuidance;

export type CropObservation = {
  id: string;
  field_id: string | null;
  crop: string;
  observed_on: string;
  notes: string;
  guidance: CropGuidance | null;
  reviewed_at: string | null;
};
