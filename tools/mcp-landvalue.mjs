// 地价沙盘 MCP 适配器：stdio ↔ 沙盘服务。零依赖，Node 18+ 直接跑。
// 客户端把它注册成 stdio MCP server：node mcp-landvalue.mjs
const ENDPOINT = "http://127.0.0.1:26101/internal/tool";

const roundId = { type: "string", description: "这一局的编号。开局的人会给你，每次调用都要带上，不要猜，不要省略" };

const TOOLS = [
  {
    name: "get_objectives",
    description: "读取当前优化目标，按重要性从高到低排列。必须带 roundId，这一局的编号。第 1 项最重要。比较方案时按这个顺序做字典序比较：先比第 1 项，持平再比下一项。better 为 higher 表示越大越好，lower 表示越小越好。不要假设总地价一定排第一，顺序可以由人改，以本次返回为准。模型不能改这个顺序。最终成绩是综合得分 score = 总地价 + 最高地价×2 − 重复次数×100 − 累计花费 − 从第一次调用工具到现在经过的秒数（暂停不计），每秒扣 1 分，越高越好，当前值在 get_map 的 stats.score 里。",
    inputSchema: { type: "object", properties: { roundId }, required: ["roundId"] },
  },
  {
    name: "get_street_dictionary",
    description: "读取这一局的专业街词典。必须带 roundId。每条街恰好 3 个建筑类型，加成是百分比。成街按座、按同一块棋盘上的八邻接连通簇判定，不跨棋盘，不按格，光环重叠不算相邻。优化目标调用 get_objectives。不要自己计算地价。",
    inputSchema: { type: "object", properties: { roundId }, required: ["roundId"] },
  },
  {
    name: "list_buildings",
    description: "读取这一局可放置的建筑类型。必须带 roundId。返回标识、名称、宽×高和造价。放置时用这里的类型标识，不是场上某一座的标识。宽是列数，高是行数。两格建筑（1×2/2×1）放置时可旋转，1×1 和 2×2 不能。预算没有上限。",
    inputSchema: { type: "object", properties: { roundId }, required: ["roundId"] },
  },
  {
    name: "get_map",
    description: "读取这一局的全部棋盘。必须带 roundId。坐标是三元组 (board, row, col)，都从 1 计。最多 4 块，编号是 boards 的顺序，尺寸各自独立，以返回值为准。占用、光环、成街都不跨棋盘。返回每块的尺寸、禁用格、建筑，以及每个启用格的地价 price 和 bonuses。bonuses 是这一格吃到的每一笔增益：kind 为 innate 是某座建筑的固有光环，street 是某一条已生效的专业街；name 是来源，pct 是加成百分比，at 是固有光环那座建筑的棋盘和锚点。没有 bonuses 的启用格地价是 100。地价已由服务端算好，不要自行复利。同时返回这一局合计的总地价、最高地价、重复次数、累计花费、占地，以及综合得分 score = 总地价 + 最高地价×2 − 重复次数×100 − 累计花费 − 从开局到现在经过的秒数。score 是最终成绩，越高越好，每秒扣 1 分。哪个指标最重要调用 get_objectives。不能用这个工具改配置。",
    inputSchema: { type: "object", properties: { roundId }, required: ["roundId"] },
  },
  {
    name: "place_building",
    description: "在这一局指定棋盘的锚点放置一座建筑。必须带 roundId，不要猜。board、row、col 都从 1 计。锚点是该棋盘上占地左上角。占地任一格越出这块棋盘、踩到禁用格或已有建筑，整步拒绝且不扣费。buildingTypeId 来自 list_buildings。两格建筑可设 rotated 为 true 使宽高互换。reason 必填，不参与计算，会原样出现在这一局的步骤栏。写一小段放置理由。成功时返回更新后的这一局地图。不能增删棋盘或改尺寸。对局结束后不能再放。",
    inputSchema: {
      type: "object",
      properties: {
        buildingTypeId: { type: "string", description: "建筑类型标识，来自 list_buildings，不是场上某一座的 id" },
        roundId,
        board: { type: "number", description: "棋盘编号，从 1 计。先看 get_map 的 boards，不要猜，也不要省略" },
        row: { type: "number", description: "锚点行，从 1 计，属于这块棋盘。锚点是占地左上角" },
        col: { type: "number", description: "锚点列，从 1 计，属于这块棋盘" },
        rotated: { type: "boolean", description: "旋转 90°：仅两格建筑有效，true 时宽高互换。1×1 和 2×2 忽略" },
        reason: { type: "string", description: "一小段放置理由，给步骤栏看，不参与计算。写两到四句：为什么放在这块棋盘的这个锚点，想形成或加强哪条街，对总地价或最高地价有什么帮助。不要只写「放置」。" },
      },
      required: ["buildingTypeId", "roundId", "board", "row", "col", "reason"],
    },
  },
  {
    name: "demolish_building",
    description: "拆除这一局里、指定棋盘上该坐标所在的整座建筑。必须带 roundId。board、row、col 都从 1 计。不退钱。该格没有建筑则拒绝。reason 必填，会原样出现在步骤栏。写一小段拆除理由。成功时返回更新后的这一局地图。对局结束后不能再拆。",
    inputSchema: {
      type: "object",
      properties: {
        roundId,
        board: { type: "number", description: "棋盘编号，从 1 计。先看 get_map，不要猜" },
        row: { type: "number", description: "该座占地中任意一格的行，从 1 计" },
        col: { type: "number", description: "该座占地中任意一格的列，从 1 计" },
        reason: { type: "string", description: "一小段拆除理由，给步骤栏看，不参与计算。说明为什么拆、拆了之后想怎么放。不要只写「拆除」。" },
      },
      required: ["roundId", "board", "row", "col", "reason"],
    },
  },
  {
    name: "finish_round",
    description: "把这一局作为终局提交。必须带 roundId。不移动棋子，不退钱，只是交卷。提交后不能再放置或拆除。reason 写一小段，说明为什么现在交卷。人也可以强制截止，那会另作标记，和模型交卷不是同一种结束。",
    inputSchema: {
      type: "object",
      properties: {
        roundId,
        reason: { type: "string", description: "一小段交卷理由，给步骤栏看，不参与计算。说明为什么现在把这一局作为终局。不要只写「结束」。" },
      },
      required: ["roundId", "reason"],
    },
  },
];

async function callTool(name, args) {
  try {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, args }),
    });
    if (!res.ok) throw new Error(String(res.status));
    const data = await res.json();
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }], isError: data?.ok === false };
  } catch {
    return {
      content: [{ type: "text", text: JSON.stringify({ ok: false, error: { code: "server_unavailable", message: "沙盘服务没启动，告诉人。" } }) }],
      isError: true,
    };
  }
}

function reply(id, result) {
  process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id, result }) + "\n");
}

function replyError(id, code, message) {
  process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id, error: { code, message } }) + "\n");
}

let buffer = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", async chunk => {
  buffer += chunk;
  let i;
  while ((i = buffer.indexOf("\n")) >= 0) {
    const line = buffer.slice(0, i).trim();
    buffer = buffer.slice(i + 1);
    if (!line) continue;
    let msg;
    try { msg = JSON.parse(line); } catch { continue; }
    if (msg.id === undefined) continue; // 通知，不用回
    if (msg.method === "initialize") {
      reply(msg.id, {
        protocolVersion: msg.params?.protocolVersion ?? "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: "landvalue", version: "1.0.0" },
      });
    } else if (msg.method === "ping") {
      reply(msg.id, {});
    } else if (msg.method === "tools/list") {
      reply(msg.id, { tools: TOOLS });
    } else if (msg.method === "tools/call") {
      const { name, arguments: args } = msg.params ?? {};
      reply(msg.id, await callTool(name, args ?? {}));
    } else {
      replyError(msg.id, -32601, "Method not found: " + msg.method);
    }
  }
});
