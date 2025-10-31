import os
from pymongo import MongoClient
from bson.objectid import ObjectId
from config.config import MongoDBConfig

# MongoDB configuration from YAML
MONGO_URI = MongoDBConfig.uri()
DB_NAME = MongoDBConfig.db_name()
QBANKS_COLLECTION = MongoDBConfig.question_banks_collection()
SESSIONS_COLLECTION = MongoDBConfig.sessions_collection()
ANSWERS_COLLECTION = MongoDBConfig.answers_collection()
STUDENTS_COLLECTION = MongoDBConfig.students_collection()


class Database:
    def __init__(self, client: MongoClient):
        self.client = client
        self.db = client[DB_NAME]

    @classmethod
    def from_env(cls):
        client = MongoClient(MONGO_URI)
        return cls(client)

    def save_normalized_qbank(self, course: str, qbank: dict) -> str:
        coll = self.db[QBANKS_COLLECTION]
        doc = {'course': course, 'qbank': qbank}
        res = coll.insert_one(doc)
        return str(res.inserted_id)

    def list_question_banks(self):
        coll = self.db[QBANKS_COLLECTION]
        docs = list(coll.find().limit(100))
        results = []
        for d in docs:
            d['_id'] = str(d['_id'])
            results.append(d)
        return results

    def get_qbank(self, qid: str):
        coll = self.db[QBANKS_COLLECTION]
        doc = coll.find_one({'_id': ObjectId(qid)})
        if not doc:
            return None
        doc['_id'] = str(doc['_id'])
        return doc
    
    def update_question_bank(self, qbank_id: str, update_data: dict):
        """Update question bank data by ID"""
        coll = self.db[QBANKS_COLLECTION]
        
        result = coll.update_one(
            {'_id': ObjectId(qbank_id)},
            {'$set': update_data}
        )
        return result.modified_count > 0
    
    def delete_question_bank(self, qbank_id: str):
        """Delete question bank by ID"""
        coll = self.db[QBANKS_COLLECTION]
        result = coll.delete_one({'_id': ObjectId(qbank_id)})
        return result.deleted_count > 0

    def create_session(self, course: str, qbank_id: str, teacher: str = None) -> str:
        coll = self.db[SESSIONS_COLLECTION]
        doc = {'course': course, 'qbank_id': qbank_id, 'teacher': teacher, 'answers': [], 'asked': []}
        res = coll.insert_one(doc)
        return str(res.inserted_id)

    def save_answer(self, session_id: str, student_name: str, question_id: str, payload: dict):
        coll = self.db[SESSIONS_COLLECTION]
        update = {'$push': {'answers': {'student': student_name, 'question_id': question_id, 'payload': payload}, 'asked': question_id}}
        coll.update_one({'_id': ObjectId(session_id)}, update)

    def get_session(self, session_id: str):
        coll = self.db[SESSIONS_COLLECTION]
        doc = coll.find_one({'_id': ObjectId(session_id)})
        if not doc:
            return None
        doc['_id'] = str(doc['_id'])
        return doc

    def mark_question_asked(self, session_id: str, question_id: str):
        coll = self.db[SESSIONS_COLLECTION]
        update = {'$addToSet': {'asked': question_id}}
        coll.update_one({'_id': ObjectId(session_id)}, update)

    def add_or_update_student(self, student_name: str, answer_data: dict):
        """
        Add or update student record with new answer data.
        answer_data should contain: {
            'question': str,
            'student_answer': str,
            'correct_answer': str,
            'is_correct': bool,
            'score': float (for descriptive answers),
            'question_type': str ('mcq', 'short', 'descriptive'),
            'timestamp': datetime
        }
        """
        from datetime import datetime
        coll = self.db[STUDENTS_COLLECTION]
        
        # Find existing student
        student = coll.find_one({'name': student_name})
        
        if student:
            # Update existing student
            update = {
                '$push': {'answers': answer_data},
                '$inc': {
                    'total_questions': 1,
                    'correct_answers': 1 if answer_data.get('is_correct') else 0
                },
                '$set': {'last_activity': datetime.now()}
            }
            coll.update_one({'name': student_name}, update)
        else:
            # Create new student
            doc = {
                'name': student_name,
                'total_questions': 1,
                'correct_answers': 1 if answer_data.get('is_correct') else 0,
                'answers': [answer_data],
                'created_at': datetime.now(),
                'last_activity': datetime.now()
            }
            coll.insert_one(doc)
    
    def get_student(self, student_name: str):
        """Get student data by name"""
        from datetime import datetime
        coll = self.db[STUDENTS_COLLECTION]
        student = coll.find_one({'name': student_name})
        if not student:
            return None
        student['_id'] = str(student['_id'])
        # Convert datetime objects to ISO strings for JSON serialization
        if 'created_at' in student and isinstance(student['created_at'], datetime):
            student['created_at'] = student['created_at'].isoformat()
        if 'last_activity' in student and isinstance(student['last_activity'], datetime):
            student['last_activity'] = student['last_activity'].isoformat()
        # Convert timestamps in answers
        if 'answers' in student and isinstance(student['answers'], list):
            for answer in student['answers']:
                if 'timestamp' in answer and isinstance(answer['timestamp'], datetime):
                    answer['timestamp'] = answer['timestamp'].isoformat()
        return student
    
    def list_all_students(self):
        """Get all students with their statistics"""
        from datetime import datetime
        coll = self.db[STUDENTS_COLLECTION]
        students = list(coll.find().sort('last_activity', -1))
        results = []
        for s in students:
            s['_id'] = str(s['_id'])
            # Convert datetime objects to ISO strings for JSON serialization
            if 'created_at' in s and isinstance(s['created_at'], datetime):
                s['created_at'] = s['created_at'].isoformat()
            if 'last_activity' in s and isinstance(s['last_activity'], datetime):
                s['last_activity'] = s['last_activity'].isoformat()
            # Convert timestamps in answers
            if 'answers' in s and isinstance(s['answers'], list):
                for answer in s['answers']:
                    if 'timestamp' in answer and isinstance(answer['timestamp'], datetime):
                        answer['timestamp'] = answer['timestamp'].isoformat()
            results.append(s)
        return results
    
    def update_student(self, student_id: str, update_data: dict):
        """Update student data by ID"""
        from datetime import datetime
        coll = self.db[STUDENTS_COLLECTION]
        
        # Add last_activity timestamp
        update_data['last_activity'] = datetime.now()
        
        result = coll.update_one(
            {'_id': ObjectId(student_id)},
            {'$set': update_data}
        )
        return result.modified_count > 0
    
    def delete_student(self, student_id: str):
        """Delete student by ID"""
        coll = self.db[STUDENTS_COLLECTION]
        result = coll.delete_one({'_id': ObjectId(student_id)})
        return result.deleted_count > 0




