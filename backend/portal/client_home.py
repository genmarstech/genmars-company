"""The client portal's home screen and its search box. Only ever the signed-in client's own records.

Meetings the client is invited to live in the Meetings service (backend-meetings, GET /api/v1/meetings/mine/);
the page reads them from there.
"""

from datetime import datetime, time, timedelta

from django.db.models import Q, Sum
from django.utils import timezone
from rest_framework import permissions
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Invoice, Message, Milestone, Order, OrderUpdate, Project
from .serializers import LiveProductSerializer, ProjectSerializer
from .views import live_products

MONTHS = 6       # months on the "Total spent" trend line
WEEKS = 8        # weeks on the milestones trend line
AHEAD_DAYS = 45  # how far ahead "Coming up" looks for milestones
FEED = 8         # activity rows


def at_noon(day):
    """Invoices carry dates, not times. Put them mid-day so they sort sensibly against timestamps."""
    return timezone.make_aware(datetime.combine(day, time(12)))


def month_starts(today, n=MONTHS):
    first = today.replace(day=1)
    starts = []
    for _ in range(n):
        starts.append(first)
        first = (first - timedelta(days=1)).replace(day=1)
    return starts[::-1]


def activity_for(user, limit=FEED):
    since = timezone.now() - timedelta(days=90)
    rows = []

    def add(at, kind, text, detail, url):
        rows.append({'kind': kind, 'text': text, 'project': detail, 'at': at, 'url': url})

    for m in Milestone.objects.filter(project__client=user, status=Milestone.Status.DONE, completed_at__gte=since).select_related('project').order_by('-completed_at')[:limit]:
        add(m.completed_at, 'milestone', f"{m.title} finished", m.project.name, f"/portal/projects/{m.project_id}")

    for msg in Message.objects.filter(client=user, created_at__gte=since).exclude(sender=user).select_related('project').order_by('-created_at')[:limit]:
        add(msg.created_at, 'message', 'New message from Genmars', msg.project.name if msg.project else '', '/portal/messages')

    invoices = Invoice.objects.filter(client=user).exclude(status=Invoice.Status.DRAFT)
    for inv in invoices.filter(paid_on__gte=since.date()).order_by('-paid_on')[:limit]:
        add(at_noon(inv.paid_on), 'paid', f"Invoice {inv.number} paid", f"KES {inv.amount:,.0f}", '/portal/invoices')
    for inv in invoices.filter(issued_on__gte=since.date()).order_by('-issued_on')[:limit]:
        add(at_noon(inv.issued_on), 'invoice', f"Invoice {inv.number} sent to you", f"KES {inv.amount:,.0f}", '/portal/invoices')

    for o in Order.objects.filter(client=user, created_at__gte=since).order_by('-created_at')[:limit]:
        add(o.created_at, 'order', f"You ordered {o.service_name.lower()}", o.number, f"/portal/orders/{o.id}")
    updates = (
        OrderUpdate.objects.filter(order__client=user, internal=False, created_at__gte=since)
        .filter(Q(kind=OrderUpdate.Kind.QUOTE) | Q(kind=OrderUpdate.Kind.STATUS)).exclude(author=user)
        .select_related('order').order_by('-created_at')[:limit]
    )
    for u in updates:
        o = u.order
        text = f"Your quote for {o.service_name.lower()} is ready" if u.kind == OrderUpdate.Kind.QUOTE else f"{o.service_name}: {Order.Status(u.status).label.lower()}" if u.status else f"{o.service_name} updated"
        add(u.created_at, 'order', text, o.number, f"/portal/orders/{o.id}")

    rows.sort(key=lambda r: r['at'], reverse=True)
    return rows[:limit]


class SummaryView(APIView):
    """Numbers, what's coming up and recent activity for the portal dashboard."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        user = request.user
        today = timezone.localdate()
        projects = Project.objects.filter(client=user)
        invoices = Invoice.objects.filter(client=user).exclude(status=Invoice.Status.DRAFT)
        unpaid = invoices.filter(status__in=[Invoice.Status.SENT, Invoice.Status.OVERDUE]).order_by('due_on')
        paid = invoices.filter(status=Invoice.Status.PAID)
        unread = Message.objects.filter(client=user, read_by_client=False).exclude(sender=user)
        quotes = Order.objects.filter(client=user, status=Order.Status.QUOTED)

        # ---- money: what they've paid, month by month
        starts = month_starts(today)
        spent_trend = [0] * MONTHS
        for day, amount in paid.filter(paid_on__gte=starts[0]).values_list('paid_on', 'amount'):
            i = (day.year - starts[0].year) * 12 + day.month - starts[0].month
            if 0 <= i < MONTHS:
                spent_trend[i] += float(amount)

        # ---- milestones finished each week on their projects
        first_week = today - timedelta(days=today.weekday()) - timedelta(weeks=WEEKS - 1)
        milestones_trend = [0] * WEEKS
        done = Milestone.objects.filter(project__client=user, status=Milestone.Status.DONE, completed_at__date__gte=first_week)
        for at in done.values_list('completed_at', flat=True):
            i = (timezone.localtime(at).date() - first_week).days // 7
            if 0 <= i < WEEKS:
                milestones_trend[i] += 1

        # ---- coming up: milestones with a date on projects that are still running
        due = (
            Milestone.objects.filter(project__client=user, due_date__isnull=False, due_date__lte=today + timedelta(days=AHEAD_DAYS))
            .exclude(status=Milestone.Status.DONE).exclude(project__status=Project.Status.COMPLETED)
            .select_related('project').order_by('due_date')[:5]
        )

        # ---- things waiting on the client
        pending = [
            {'kind': 'quote', 'title': f"Review your quote for {o.service_name.lower()}", 'detail': f"KES {o.quoted_price:,.0f}" if o.quoted_price is not None else '', 'url': f"/portal/orders/{o.id}"}
            for o in quotes
        ] + [
            {'kind': 'invoice', 'title': f"Pay invoice {i.number}", 'detail': f"KES {i.amount:,.0f}" + (' · overdue' if i.status == Invoice.Status.OVERDUE or (i.due_on and i.due_on < today) else f" · due {i.due_on:%d %b}" if i.due_on else ''), 'url': '/portal/invoices'}
            for i in unpaid
        ]
        unread_count = unread.count()
        if unread_count:
            pending.append({'kind': 'message', 'title': f"Read {unread_count} new message{'s' if unread_count > 1 else ''}", 'detail': 'From the Genmars team', 'url': '/portal/messages'})

        month_start = today.replace(day=1)
        return Response({
            'active_projects': sum(1 for p in projects if p.is_active),
            'completed_projects': projects.filter(status=Project.Status.COMPLETED).count(),
            'milestones_done_this_month': done.filter(completed_at__date__gte=month_start).count(),
            'milestones_trend': milestones_trend,
            'invoices': invoices.count(),
            'unpaid_total': unpaid.aggregate(total=Sum('amount'))['total'] or 0,
            'total_spent': paid.aggregate(total=Sum('amount'))['total'] or 0,
            'spent_this_month': spent_trend[-1],
            'spent_trend': spent_trend,
            'unread_messages': unread_count,
            'pending': pending,
            'projects': ProjectSerializer(projects.exclude(status=Project.Status.COMPLETED).order_by('-updated_at')[:4], many=True).data,
            'due_milestones': [
                {'id': m.id, 'title': m.title, 'due_date': m.due_date, 'status': m.status, 'overdue': m.due_date < today, 'project': m.project.name, 'project_id': m.project_id}
                for m in due
            ],
            'activity': activity_for(user),
            'open_orders': Order.objects.filter(client=user, status__in=Order.OPEN).count(),
            'products': LiveProductSerializer(live_products(), many=True).data,
            'quotes_waiting': [
                {'id': o.id, 'number': o.number, 'service': o.service_name, 'price': o.quoted_price, 'valid_until': o.quote_valid_until}
                for o in quotes
            ],
        })


class SearchView(APIView):
    """The portal's search box: the client's own projects, orders and invoices."""

    permission_classes = [permissions.IsAuthenticated]
    PER_KIND = 5

    def get(self, request):
        q = (request.query_params.get('q') or '').strip()
        if len(q) < 2:
            return Response([])
        user, n = request.user, self.PER_KIND
        results = []
        for p in Project.objects.filter(client=user).filter(Q(name__icontains=q) | Q(summary__icontains=q))[:n]:
            results.append({'kind': 'project', 'id': p.id, 'title': p.name, 'subtitle': f"{p.get_status_display()} · {p.progress}% done", 'url': f"/portal/projects/{p.id}"})
        for o in Order.objects.filter(client=user).filter(Q(number__icontains=q) | Q(service_name__icontains=q) | Q(brief__icontains=q))[:n]:
            results.append({'kind': 'order', 'id': o.id, 'title': f"{o.number} · {o.service_name}", 'subtitle': o.get_status_display(), 'url': f"/portal/orders/{o.id}"})
        invoices = Invoice.objects.filter(client=user).exclude(status=Invoice.Status.DRAFT)
        for i in invoices.filter(Q(number__icontains=q) | Q(description__icontains=q) | Q(project__name__icontains=q))[:n]:
            results.append({'kind': 'invoice', 'id': i.id, 'title': i.number, 'subtitle': f"KES {i.amount:,.0f} · {i.get_status_display()}", 'url': '/portal/invoices'})
        return Response(results)
