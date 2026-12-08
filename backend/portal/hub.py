"""The team's home screen: my numbers with a short trend, my open tasks, the projects I'm on and what the team just did.

Meetings live in their own service (backend-meetings); the page reads them from there.
"""

from datetime import datetime, time, timedelta

from django.db.models import F, Sum
from django.utils import timezone
from rest_framework.response import Response
from rest_framework.views import APIView

from applications_communications.models import Enquiry
from .models import Invoice, Message, Milestone, Order, Project, Task, TimeEntry
from .team import Staff
from .workspace import ACTIVE_PROJECT, first_name

DAYS = 14   # length of the small trend lines on the stat cards
WEEKS = 8   # length of the trend line next to each project
FEED = 8    # team activity rows


def daily(dates, start, n=DAYS):
    counts = [0] * n
    for d in dates:
        i = (d - start).days
        if 0 <= i < n:
            counts[i] += 1
    return counts


def local_day(dt):
    return timezone.localtime(dt).date()


def week_start(day):
    return day - timedelta(days=day.weekday())


class HubView(APIView):
    permission_classes = [Staff]

    def get(self, request):
        me = request.user
        today = timezone.localdate()
        start = today - timedelta(days=DAYS - 1)

        # ---- my tasks
        open_tasks = Task.objects.filter(assignee=me).exclude(status=Task.Status.DONE).select_related('project', 'client')
        tasks = sorted(
            open_tasks,
            key=lambda t: (t.status != Task.Status.DOING, t.due_date is None, t.due_date or today, t.priority != Task.Priority.HIGH),
        )
        due_now = [t for t in tasks if t.due_date and t.due_date <= today]
        done_dates = [local_day(d) for d in Task.objects.filter(assignee=me, completed_at__date__gte=start).values_list('completed_at', flat=True)]

        # ---- my hours, this week against the same days last week
        mine = TimeEntry.objects.filter(user=me)
        by_day = dict(mine.filter(date__gte=start).values('date').annotate(m=Sum('minutes')).values_list('date', 'm'))
        monday = week_start(today)
        this_week = mine.filter(date__gte=monday, date__lte=today).aggregate(m=Sum('minutes'))['m'] or 0
        last_week = mine.filter(date__gte=monday - timedelta(days=7), date__lte=today - timedelta(days=7)).aggregate(m=Sum('minutes'))['m'] or 0

        # ---- projects: the ones I have tasks on or logged time to lately, else every active one
        recent = today - timedelta(days=30)
        my_ids = set(Task.objects.filter(assignee=me, project__isnull=False).exclude(status=Task.Status.DONE).values_list('project_id', flat=True))
        my_ids |= set(mine.filter(date__gte=recent).values_list('project_id', flat=True))
        active = Project.objects.filter(ACTIVE_PROJECT).select_related('client')
        projects = list(active.filter(id__in=my_ids)) or list(active)
        projects.sort(key=lambda p: ({'off_track': 0, 'at_risk': 1}.get(p.health, 2), p.due_date is None, p.due_date or today))
        projects = projects[:5]
        first_week = week_start(today) - timedelta(weeks=WEEKS - 1)
        weekly = {p.id: [0] * WEEKS for p in projects}
        for pid, d, m in TimeEntry.objects.filter(project__in=weekly, date__gte=first_week).values_list('project_id', 'date', 'minutes'):
            weekly[pid][(d - first_week).days // 7] += m
        milestone_days = [local_day(d) for d in Milestone.objects.filter(completed_at__date__gte=start).values_list('completed_at', flat=True)]

        return Response({
            'stats': {
                'tasks_due': len(due_now),
                'tasks_open': len(tasks),
                'tasks_done_trend': daily(done_dates, start),
                'active_projects': active.count(),
                'milestones_trend': daily(milestone_days, start),
                'minutes_this_week': this_week,
                'minutes_last_week': last_week,
                'minutes_trend': [by_day.get(start + timedelta(days=i), 0) for i in range(DAYS)],
            },
            'tasks': [
                {
                    'id': t.id, 'title': t.title, 'status': t.status, 'priority': t.priority, 'due_date': t.due_date,
                    'overdue': bool(t.due_date and t.due_date < today),
                    'project': t.project.name if t.project else '', 'project_id': t.project_id,
                    'client': t.client.full_name if t.client else '',
                }
                for t in tasks[:20]
            ],
            'projects_scope': 'mine' if my_ids & {p.id for p in projects} else 'all',
            'projects': [
                {
                    'id': p.id, 'name': p.name, 'summary': p.summary, 'client': p.owner_name, 'kind': p.kind,
                    'health': p.health, 'health_label': p.get_health_display(), 'progress': p.progress,
                    'due_date': p.due_date, 'hours_trend': [round(m / 60, 1) for m in weekly[p.id]],
                }
                for p in projects
            ],
            'activity': team_activity(),
        })


def team_activity(limit=FEED):
    """The latest things that happened across the team, newest first."""
    since = timezone.now() - timedelta(days=30)
    rows = []

    def add(at, kind, title, detail, url):
        rows.append({'at': at, 'kind': kind, 'title': title, 'detail': detail, 'url': url})

    for t in Task.objects.filter(status=Task.Status.DONE, completed_at__gte=since).select_related('assignee', 'project').order_by('-completed_at')[:limit]:
        add(t.completed_at, 'task', f"{first_name(t.assignee) or 'Someone'} finished a task", t.title + (f" · {t.project.name}" if t.project else ''),
            f"/team/projects/{t.project_id}" if t.project_id else '/team/work')
    for m in Milestone.objects.filter(completed_at__gte=since).select_related('project').order_by('-completed_at')[:limit]:
        add(m.completed_at, 'milestone', f"Milestone done on {m.project.name}", m.title, f"/team/projects/{m.project_id}")
    for p in Project.objects.filter(went_live_at__gte=since).order_by('-went_live_at')[:limit]:
        add(p.went_live_at, 'live', f"{p.name} went live", p.app_url or 'Now in production', f"/team/projects/{p.id}")
    for o in Order.objects.filter(created_at__gte=since).select_related('client').order_by('-created_at')[:limit]:
        add(o.created_at, 'order', f"New order from {o.client.full_name}", f"{o.number} · {o.service_name}", f"/team/orders/{o.id}")
    for o in Order.objects.filter(accepted_at__gte=since).select_related('client').order_by('-accepted_at')[:limit]:
        add(o.accepted_at, 'order', f"{o.client.full_name} accepted a quote", f"{o.number} · {o.service_name}", f"/team/orders/{o.id}")
    for inv in Invoice.objects.filter(status=Invoice.Status.PAID, paid_on__gte=since.date()).select_related('client').order_by('-paid_on')[:limit]:
        at = timezone.make_aware(datetime.combine(inv.paid_on, time(12)))
        add(min(at, timezone.now()), 'paid', f"{inv.client.full_name} paid {inv.number}", f"KES {inv.amount:,.0f}", f"/team/invoices#invoice-{inv.id}")
    for lead in Enquiry.objects.filter(created_at__gte=since).order_by('-created_at')[:limit]:
        add(lead.created_at, 'lead', f"New lead: {lead.full_name}", lead.get_service_display(), f"/team/leads#lead-{lead.id}")
    for msg in Message.objects.filter(created_at__gte=since).filter(sender=F('client')).select_related('client').order_by('-created_at')[:limit]:
        add(msg.created_at, 'message', f"Message from {msg.client.full_name}", msg.body[:120], f"/team/messages?client={msg.client_id}")

    rows.sort(key=lambda r: r['at'], reverse=True)
    return rows[:limit]

