import { Chat } from './Chat';

export const metadata = { title: 'Chat' };

export default async function WidgetPage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  return <Chat widgetKey={key} />;
}
