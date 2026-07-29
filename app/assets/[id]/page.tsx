import { redirect } from 'next/navigation';

export default function AssetDetailLegacyRedirect({ params }: { params: { id: string } }) {
  redirect('/fields/' + params.id);
}
