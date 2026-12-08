from datetime import timedelta

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APITestCase

from .models import Invoice, Message, Milestone, Order, OrderUpdate, Project, ServiceOffering

User = get_user_model()


class ClientHomeTests(APITestCase):

    def setUp(self):
        self.today = timezone.localdate()
        self.alice = User.objects.create_user(email='alice@example.com', password='S3cure-pass-123', full_name='Alice Wanjiru')
        self.bob = User.objects.create_user(email='bob@example.com', password='S3cure-pass-123', full_name='Bob Kamau')
        self.staff = User.objects.create_user(email='edwin@example.com', password='S3cure-pass-123', full_name='Edwin Mwangi', is_staff=True)
        self.site = Project.objects.create(client=self.alice, name='Website redesign', status='in_progress', progress=40)
        Project.objects.create(client=self.alice, name='Old job', status='completed')
        self.bobs = Project.objects.create(client=self.bob, name='Bob shop', status='in_progress')
        self.client.force_authenticate(self.alice)

    def test_spent_and_pending(self):
        Invoice.objects.create(client=self.alice, number='GM-1', amount=20000, status='paid', issued_on=self.today, paid_on=self.today)
        Invoice.objects.create(client=self.alice, number='GM-2', amount=5000, status='overdue', issued_on=self.today)
        Invoice.objects.create(client=self.alice, number='GM-3', amount=9000, status='draft')
        Invoice.objects.create(client=self.bob, number='GM-4', amount=70000, status='paid', paid_on=self.today)
        Message.objects.create(client=self.alice, sender=self.staff, body='Hi')
        data = self.client.get('/api/v1/portal/summary/').data
        self.assertEqual(float(data['total_spent']), 20000)
        self.assertEqual(data['spent_trend'][-1], 20000)
        self.assertEqual(len(data['spent_trend']), 6)
        self.assertEqual([p['kind'] for p in data['pending']], ['invoice', 'message'])
        self.assertIn('overdue', data['pending'][0]['detail'])
        kinds = {a['kind'] for a in data['activity']}
        self.assertEqual(kinds, {'paid', 'invoice', 'message'})
        self.assertNotIn('GM-4', str(data))
        self.assertNotIn('GM-3', str(data))

    def test_coming_up_milestones_and_trend(self):
        Milestone.objects.create(project=self.site, title='Launch', due_date=self.today + timedelta(days=5))
        Milestone.objects.create(project=self.site, title='Far away', due_date=self.today + timedelta(days=200))
        Milestone.objects.create(project=self.site, title='Design', status='done', due_date=self.today, completed_at=timezone.now())
        Milestone.objects.create(project=self.bobs, title='Not mine', due_date=self.today + timedelta(days=2))
        data = self.client.get('/api/v1/portal/summary/').data
        self.assertEqual([m['title'] for m in data['due_milestones']], ['Launch'])
        self.assertEqual(data['milestones_trend'][-1], 1)
        self.assertEqual(data['milestones_done_this_month'], 1)
        self.assertEqual(data['activity'][0]['url'], f'/portal/projects/{self.site.id}')

    def test_quote_ready_shows_in_pending_and_activity(self):
        service = ServiceOffering.objects.first()
        order = Order.objects.create(client=self.alice, service=service, service_name='Websites', starting_price=20000, brief='A site', status='quoted', quoted_price=45000)
        OrderUpdate.objects.create(order=order, author=self.staff, kind='quote', status='quoted', body='Here you go')
        OrderUpdate.objects.create(order=order, author=self.staff, kind='comment', body='Internal', internal=True)
        data = self.client.get('/api/v1/portal/summary/').data
        self.assertEqual(data['pending'][0]['kind'], 'quote')
        self.assertEqual(data['pending'][0]['url'], f'/portal/orders/{order.id}')
        texts = [a['text'] for a in data['activity']]
        self.assertIn('Your quote for websites is ready', texts)
        self.assertIn('You ordered websites', texts)

    def test_search_only_my_things(self):
        Invoice.objects.create(client=self.alice, project=self.site, number='GM-10', amount=1000, status='sent')
        Invoice.objects.create(client=self.alice, number='GM-11', amount=1000, status='draft')
        results = self.client.get('/api/v1/portal/search/?q=website').data
        self.assertEqual({r['kind'] for r in results}, {'project', 'invoice'})
        self.assertEqual(self.client.get('/api/v1/portal/search/?q=bob').data, [])
        self.assertEqual(self.client.get('/api/v1/portal/search/?q=GM-11').data, [])

    def test_search_needs_sign_in(self):
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get('/api/v1/portal/search/?q=web').status_code, 401)
