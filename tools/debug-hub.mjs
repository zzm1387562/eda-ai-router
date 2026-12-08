import { createClient } from './lib/hub.mjs';

const client = createClient(10000);

try {
	console.log('发 ping…');
	const result = await client.call('ping');
	console.log('收到：', JSON.stringify(result).slice(0, 120));
} catch (error) {
	console.log('失败：', error.message);
} finally {
	client.close();
	process.exit(0);
}
