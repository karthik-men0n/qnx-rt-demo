// n8n Workflow SDK source for "SYNAPSE · QNX run reports" (n8n Cloud).
// Credentials are referenced by name only; create a Bearer Auth credential holding a
// Trigger.dev Production trigger-only key. The data table is looked up by name (synapse_qnx_runs).
import { workflow, node, trigger, ifElse, newCredential, expr } from '@n8n/workflow-sdk';

const receiveRun = trigger({
  type: 'n8n-nodes-base.webhook', version: 2.3,
  config: { name: 'QNX run report', parameters: { httpMethod: 'POST', path: 'synapse-qnx-run', responseMode: 'responseNode', options: {} }, position: [0, 300] }
});

const summarise = node({
  type: 'n8n-nodes-base.code', version: 2,
  config: {
    name: 'Summarise run',
    parameters: {
      mode: 'runOnceForEachItem', language: 'javaScript',
      jsCode: "const r = $json.body || {};\nconst nodes = Array.isArray(r.nodes) ? r.nodes : [];\nconst meta = (r.workflow && r.workflow.nodes) || [];\nconst nameOf = (id) => (meta.find((m) => m.id === id) || {}).name || id;\nlet worst = null;\nfor (const n of nodes) {\n  const rate = n.jobs ? n.misses / n.jobs : 0;\n  if (!worst || rate > worst.rate || (rate === worst.rate && n.peak_us > worst.peak_us)) {\n    worst = { id: n.id, rate, peak_us: n.peak_us, misses: n.misses, jobs: n.jobs };\n  }\n}\nconst totalJobs = nodes.reduce((s, n) => s + (n.jobs || 0), 0);\nconst totalMisses = nodes.reduce((s, n) => s + (n.misses || 0), 0);\nconst buildMatches = !!r.build && r.build === r.expected_build;\nconst verdict = !nodes.length ? 'invalid' : !buildMatches ? 'build_mismatch' : totalMisses > 0 ? 'deadline_misses' : 'ok';\nlet summary = 'No samples in report';\nif (verdict === 'ok') summary = 'All ' + totalJobs + ' jobs met their deadlines (' + r.build + ')';\nif (verdict === 'deadline_misses') summary = nameOf(worst.id) + ' (' + worst.id + ') missed ' + worst.misses + ' of ' + worst.jobs + ' deadlines, peak ' + (worst.peak_us / 1000).toFixed(2) + ' ms (' + r.build + ')';\nif (verdict === 'build_mismatch') summary = 'CSV build ' + r.build + ' does not match report build ' + r.expected_build;\nreturn {\n  json: {\n    build: r.build || '',\n    build_matches: buildMatches,\n    os: r.os || '',\n    verdict,\n    total_jobs: totalJobs,\n    total_misses: totalMisses,\n    worst_node: worst ? worst.id : '',\n    worst_miss_rate: worst ? Math.round(worst.rate * 10000) / 10000 : 0,\n    worst_peak_ms: worst ? worst.peak_us / 1000 : 0,\n    summary,\n    received_at: $now.toISO(),\n    report: r\n  }\n};"
    },
    position: [240, 300]
  }
});

const saveRun = node({
  type: 'n8n-nodes-base.dataTable', version: 1.1,
  config: {
    name: 'Save run history',
    parameters: {
      resource: 'row', operation: 'insert',
      dataTableId: { __rl: true, mode: 'name', value: 'synapse_qnx_runs' },
      columns: {
        mappingMode: 'defineBelow',
        value: {
          build: expr('{{ $json.build }}'), build_matches: expr('{{ $json.build_matches }}'), os: expr('{{ $json.os }}'),
          verdict: expr('{{ $json.verdict }}'), total_jobs: expr('{{ $json.total_jobs }}'), total_misses: expr('{{ $json.total_misses }}'),
          worst_node: expr('{{ $json.worst_node }}'), worst_miss_rate: expr('{{ $json.worst_miss_rate }}'), worst_peak_ms: expr('{{ $json.worst_peak_ms }}'),
          summary: expr('{{ $json.summary }}'), received_at: expr('{{ $json.received_at }}')
        }
      }
    },
    position: [480, 300]
  }
});

const anyMisses = ifElse({
  version: 2.4,
  config: {
    name: 'Deadline misses?',
    parameters: { conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2 }, conditions: [{ leftValue: expr("{{ $('Summarise run').item.json.verdict }}"), operator: { type: 'string', operation: 'equals' }, rightValue: 'deadline_misses' }], combinator: 'and' } },
    position: [720, 300]
  }
});

const handOff = node({
  type: 'n8n-nodes-base.httpRequest', version: 4.5,
  config: {
    name: 'Hand off to Trigger.dev',
    parameters: {
      method: 'POST', url: 'https://api.trigger.dev/api/v1/tasks/synapse-deadline-miss/trigger',
      authentication: 'genericCredentialType', genericAuthType: 'httpBearerAuth',
      sendBody: true, contentType: 'json', specifyBody: 'json',
      jsonBody: expr("{{ JSON.stringify({ payload: $('Summarise run').item.json }) }}"),
      options: { timeout: 15000 }
    },
    credentials: { httpBearerAuth: newCredential('Trigger.dev secret key') },
    retryOnFail: true, maxTries: 3, waitBetweenTries: 2000, onError: 'continueRegularOutput',
    position: [960, 200]
  }
});

const respond = node({
  type: 'n8n-nodes-base.respondToWebhook', version: 1.5,
  config: {
    name: 'Reply to QNX target',
    parameters: { respondWith: 'json', responseBody: expr("{{ { verdict: $('Summarise run').item.json.verdict, summary: $('Summarise run').item.json.summary, build: $('Summarise run').item.json.build, trigger_run: $('Hand off to Trigger.dev').isExecuted ? ($('Hand off to Trigger.dev').item.json.id || null) : null } }}"), options: {} },
    position: [1200, 300]
  }
});

export default workflow('synapse-qnx-runs', 'SYNAPSE · QNX run reports')
  .add(receiveRun).to(summarise).to(saveRun)
  .to(anyMisses.onTrue(handOff.to(respond)).onFalse(respond))
  .group('Record the run', [summarise, saveRun], { description: 'Summarises the JSON posted by report.sh on the QNX target and stores one row per run in synapse_qnx_runs.' });
