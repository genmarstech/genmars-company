from datetime import timedelta

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APITestCase

from applications_communications.models import Enquiry
from .models import Milestone, Order, Project, Task, TimeEntry

User = get_user_model()


class HubTests(APITestCase):

    def setUp(self):
        self.today = timezone.localdate()
        self.alice = User.objects.create_user(email='alice@example.com', password='S3cure-pass-123', full_name='Alice Wanjiru')
        self.edwin = User.objects.create_user(email='edwin@example.com', password='S3cure-pass-123', full_name='Edwin Mwangi', is_staff=True)
        self.grace = User.objects.create_user(email='grace@example.com', password='S3cure-pass-123', full_name='Grace Otieno', is_staff=True)
        self.site = Project.objects.create(client=self.alice, name='Website redesign', status='in_progress', health='at_risk')
        self.shop = Project.objects.create(client=self.alice, name='Online shop', status='in_progress')
        Project.objects.create(client=self.alice, name='Old job', status='completed')
        self.client.force_authenticate(self.edwin)

    def test_staff_only(self):
        self.client.force_authenticate(self.alice)
        self.assertEqual(self.client.get('/api/v1/team/hub/').status_code, 403)

    def test_numbers_tasks_and_my_projects(self):
        Task.objects.create(title='Late', assignee=self.edwin, project=self.site, due_date=self.today - timedelta(days=2))
        Task.objects.create(title='Doing it', assignee=self.edwin, status='doing')
        Task.objects.create(title='Hers', assignee=self.grace, due_date=self.today)
        done = Task.objects.create(title='Done', assignee=self.edwin, status='done')
        done.completed_at = timezone.now()
        done.save()
        TimeEntry.objects.create(project=self.site, user=self.edwin, date=self.today, minutes=90)
        TimeEntry.objects.create(project=self.site, user=self.edwin, date=self.today - timedelta(days=7), minutes=60)

        r = self.client.get('/api/v1/team/hub/').data
        s = r['stats']
        self.assertEqual(s['tasks_due'], 1)
        self.assertEqual(s['tasks_open'], 2)
        self.assertEqual(s['tasks_done_trend'][-1], 1)
        self.assertEqual(s['active_projects'], 2)
        self.assertEqual(s['minutes_this_week'], 90)
        self.assertEqual(s['minutes_last_week'], 60)
        self.assertEqual(s['minutes_trend'][-1], 90)
        # doing first, then by due date
        self.assertEqual([t['title'] for t in r['tasks']], ['Doing it', 'Late'])
        self.assertTrue(r['tasks'][1]['overdue'])
        # only the project I work on
        self.assertEqual(r['projects_scope'], 'mine')
        self.assertEqual([p['name'] for p in r['projects']], ['Website redesign'])
        self.assertEqual(r['projects'][0]['hours_trend'][-1], 1.5)

    def test_falls_back_to_all_active_projects(self):
        r = self.client.get('/api/v1/team/hub/').data
        self.assertEqual(r['projects_scope'], 'all')
        self.assertEqual([p['name'] for p in r['projects']], ['Website redesign', 'Online shop'])  # at risk first

    def test_team_activity_newest_first(self):
        m = Milestone.objects.create(project=self.shop, title='Checkout', status='done')
        m.completed_at = timezone.now() - timedelta(hours=3)
        m.save()
        Enquiry.objects.create(full_name='New Lead', email='lead@example.com', phone_number='0700000000', message='Hi', service='website')
        t = Task.objects.create(title='Wireframes', assignee=self.grace, project=self.site, status='done')
        t.completed_at = timezone.now() - timedelta(hours=1)
        t.save()
        rows = self.client.get('/api/v1/team/hub/').data['activity']
        self.assertEqual([r['kind'] for r in rows], ['lead', 'task', 'milestone'])
        self.assertEqual(rows[1]['title'], 'Grace finished a task')
        self.assertEqual(rows[2]['url'], f'/team/projects/{self.shop.id}')
