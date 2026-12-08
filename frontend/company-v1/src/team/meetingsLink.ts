/** The Meetings tool is its own site (frontend/meetings). */
export const MEETINGS_URL: string = import.meta.env.VITE_MEETINGS_URL || 'https://meetings.genmars.co.ke'
export const meetingUrl = (id: number) => `${MEETINGS_URL}/${id}`
