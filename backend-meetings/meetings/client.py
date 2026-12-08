"""What a client may see of the Meetings tool: the upcoming calls they're invited to, for the portal's
"Coming up" card. Nothing else: no notes, records, other guests or internal meetings."""

from datetime import timedelta

from django.db.models import Q
from django.utils import timezone
from rest_framework import permissions
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Meeting, Participant


class SignedIn(permissions.BasePermission):
    def has_permission(self, request, view):
        return bool(request.user and request.user.is_active)


class MyMeetingsView(APIView):
    """GET /api/v1/meetings/mine/: planned or live meetings the signed-in person is invited to."""

    permission_classes = [SignedIn]
    LIMIT = 5

    def get(self, request):
        user = request.user
        now = timezone.now()
        invites = Participant.objects.filter(Q(user=user) | Q(email__iexact=user.email)).select_related('meeting__project', 'meeting__organizer')
        invites = invites.filter(
            meeting__status__in=[Meeting.Status.PLANNED, Meeting.Status.LIVE],
            # a planned meeting that should have ended a while ago is stale, not upcoming
            meeting__scheduled_start__gte=now - timedelta(hours=3),
        ).exclude(response=Participant.Response.DECLINED).order_by('meeting__scheduled_start')

        rows, seen = [], set()
        for p in invites:
            m = p.meeting
            if m.id in seen:
                continue
            seen.add(m.id)
            rows.append({
                'id': m.id,
                'title': m.title,
                'scheduled_start': m.scheduled_start,
                'scheduled_end': m.scheduled_end,
                'status': m.status,
                'meet_uri': m.meet_uri if m.conference_status == Meeting.Conference.READY else '',
                'calendar_link': m.calendar_link,
                'response': p.response,
                'response_label': p.get_response_display(),
                'host': (m.organizer.full_name or '') if m.organizer else '',
                # only name the project when it is theirs
                'project': m.project.name if m.project and m.project.client_id == user.id else '',
            })
            if len(rows) == self.LIMIT:
                break
        return Response({'upcoming': rows})
