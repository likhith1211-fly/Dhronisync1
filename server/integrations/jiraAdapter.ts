export interface JiraSyncTask {
  externalId: string;
  summary: string;
  description: string;
  dueDate?: string;
  classroomCode?: string;
}

export interface JiraIntegrationStatus {
  enabled: boolean;
  configured: boolean;
  baseUrlSet: boolean;
  projectKey: string | null;
  message: string;
}

export interface JiraSyncResult {
  synced: boolean;
  issueKey?: string;
  status: 'disabled' | 'skipped' | 'synced' | 'failed';
  message: string;
}

export function getJiraStatus(): JiraIntegrationStatus {
  const enabled = process.env.JIRA_ENABLED === 'true';
  const baseUrl = (process.env.JIRA_BASE_URL || '').trim();
  const projectKey = (process.env.JIRA_PROJECT_KEY || '').trim() || null;
  const hasCreds = Boolean(
    baseUrl &&
      (process.env.JIRA_USER_EMAIL || '').trim() &&
      (process.env.JIRA_API_TOKEN || '').trim() &&
      projectKey
  );

  if (!enabled) {
    return {
      enabled: false,
      configured: hasCreds,
      baseUrlSet: Boolean(baseUrl),
      projectKey,
      message: 'Jira integration is optional and currently disabled (set JIRA_ENABLED=true to enable).',
    };
  }

  if (!hasCreds) {
    return {
      enabled: true,
      configured: false,
      baseUrlSet: Boolean(baseUrl),
      projectKey,
      message: 'Jira is enabled but missing required server environment variables (JIRA_BASE_URL, JIRA_USER_EMAIL, JIRA_API_TOKEN, JIRA_PROJECT_KEY).',
    };
  }

  return {
    enabled: true,
    configured: true,
    baseUrlSet: true,
    projectKey,
    message: `Jira connector ready for project ${projectKey}.`,
  };
}

export async function syncTaskToJira(task: JiraSyncTask): Promise<JiraSyncResult> {
  const status = getJiraStatus();
  if (!status.enabled) {
    return { synced: false, status: 'disabled', message: status.message };
  }
  if (!status.configured) {
    return { synced: false, status: 'skipped', message: status.message };
  }

  const baseUrl = (process.env.JIRA_BASE_URL || '').replace(/\/+$/, '');
  const email = process.env.JIRA_USER_EMAIL || '';
  const apiToken = process.env.JIRA_API_TOKEN || '';
  const projectKey = process.env.JIRA_PROJECT_KEY || '';

  try {
    const authHeader = Buffer.from(`${email}:${apiToken}`).toString('base64');
    const response = await fetch(`${baseUrl}/rest/api/3/issue`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authHeader}`,
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        fields: {
          project: { key: projectKey },
          summary: `[Dhronisync4] ${task.summary}`.slice(0, 240),
          issuetype: { name: 'Task' },
          description: {
            type: 'doc',
            version: 1,
            content: [
              {
                type: 'paragraph',
                content: [
                  {
                    type: 'text',
                    text: `${task.description}${task.dueDate ? `\nDue: ${task.dueDate}` : ''}${task.classroomCode ? `\nClassroom: ${task.classroomCode}` : ''}\nRef: ${task.externalId}`,
                  },
                ],
              },
            ],
          },
        },
      }),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      return {
        synced: false,
        status: 'failed',
        message: `Jira API returned ${response.status}: ${errText.slice(0, 200)}`,
      };
    }

    const data = (await response.json()) as { key?: string };
    return {
      synced: true,
      issueKey: data.key,
      status: 'synced',
      message: `Synced to Jira issue ${data.key || 'created'}.`,
    };
  } catch (err) {
    return {
      synced: false,
      status: 'failed',
      message: err instanceof Error ? err.message : 'Jira request failed.',
    };
  }
}
